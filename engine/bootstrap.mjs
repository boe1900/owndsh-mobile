/**
 * [INPUT]: 依赖实际安装的包版本、DSH profile-boot、官方 webserver/entry-url、Cookie 交换与 native-request 私有代次传输
 * [OUTPUT]: 启动并核验真实 Web profile；装配宿主环境、官方 chat 与系统浏览器交接
 * [POS]: mobile/engine 的跨平台入口；平台只提供路径、浏览器和回调交付，不拥有 DSH 会话或认证令牌
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { Context } from '@deepseek-ai/cordis';
import harnessPackage from '@deepseek-ai/dsh/package.json' with { type: 'json' };
import pluginPackage from 'owndsh-plugin/package.json' with { type: 'json' };
import { mkdir, readFile, writeFile, rename, open, realpath } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createNativeRequester } from './native-request.mjs';
import { configureHost } from './host.mjs';
import { isMainThread } from 'node:worker_threads';
import { parseRuntimeConfig } from './runtime-config.mjs';
import { configureNativeStorage, verifyNativeStorage } from './native-storage.mjs';

const [configPath] = process.argv.slice(2);
const config = parseRuntimeConfig(JSON.parse(await readFile(configPath, 'utf8')));
const root = dirname(fileURLToPath(import.meta.url));
const { generation, runDirectory, home, workspace } = config;
for (const path of [runDirectory, home, workspace]) await mkdir(path, { recursive: true });
process.env.DSH_HOME = home;
process.env.DSH_TELEMETRY_DISABLED = '1';
process.env.HOME = home;
process.env.TMPDIR = join(home, 'tmp');
await mkdir(process.env.TMPDIR, { recursive: true });
if (isMainThread) process.chdir(workspace);
else if (process.cwd() !== await realpath(workspace)) throw new Error('Supervisor workspace mismatch');

async function writeAtomic(name, value) {
  const path = join(runDirectory, name);
  await writeFile(`${path}.tmp`, JSON.stringify(value), { mode: 0o600 });
  await rename(`${path}.tmp`, path);
}
async function publish(state) { await writeAtomic('state.json', { generation, ...state }); }

const requestNative = createNativeRequester({ generation, runDirectory });
configureHost(requestNative, config.native.authorizationCallbackUri);

try {
  await publish({ phase: 'starting' });
  const platformPatch = await configureNativeStorage(config.native);
  const nativeStorage = await verifyNativeStorage(runDirectory);
  if (config.runtimeTest) {
    const { tryLockExclusive } = await import('@deepseek-ai/node-addon-system/flock');
    const held = await open(join(runDirectory, 'worker-held.lock'), 'a');
    await tryLockExclusive(held.fd);
    globalThis[Symbol.for('owndsh.mobile.testLock')] = held;
    setInterval(async () => {
      try {
        const command = JSON.parse(await readFile(join(runDirectory, 'fail-worker.json'), 'utf8'));
        if (command.generation === generation) process.exit(77);
      } catch (error) { if (error.code !== 'ENOENT') process.stderr.write('OWNDSH_TEST invalid command\n'); }
    }, 100).unref();
  }
  const { initProfile, loadProfileDirectory, auditStartupEntries } = await import('@deepseek-ai/dsh-app-boot');
  const { createLaunchEnvironmentSnapshot } = await import('@deepseek-ai/dsh-launch-environment');
  const { runProfile } = await import('@deepseek-ai/dsh/profile-boot');
  const profileDirectory = join(home, 'profiles', 'mobile');
  initProfile(profileDirectory, ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', 'owndsh-plugin']);
  const overlay = join(runDirectory, 'mobile.patch.yml');
  const overlaySource = await readFile(join(root, 'mobile.patch.yml'), 'utf8');
  await writeFile(overlay, overlaySource.replace('MOBILE_HOST_FILE', pathToFileURL(join(root, 'host.mjs')).href));
  const anchor = join(root, 'package.json');
  const profile = loadProfileDirectory('owndsh-mobile', profileDirectory, anchor);
  if (profile.skippedBundles.length) throw new Error(JSON.stringify(profile.skippedBundles));
  const { ctx } = await runProfile({
    profile: 'mobile',
    environment: createLaunchEnvironmentSnapshot([{ source: 'process', values: process.env }]),
    resolvedProfile: { profile, installAnchor: anchor },
    patchFiles: platformPatch ? [overlay, platformPatch] : [overlay],
    args: ['--host', '127.0.0.1', '--port', '0', '--no-open'],
  });
  await ctx.loader.await();
  await auditStartupEntries(ctx[Context.root], 'owndsh-mobile', () => {});
  for (const service of ['owndshHost', 'enterprisePlatform', 'connection', 'webServer', 'sessionController', 'attachments', 'agentPresets']) {
    if (!ctx.get(service)) throw new Error(`Required DSH/OwnDsh service did not activate: ${service}`);
  }
  const chatPreset = (await ctx.agentPresets.compositionInventory()).find(preset => preset.id === 'chat');
  if (!chatPreset || chatPreset.broken !== undefined) throw new Error(`Official chat preset is unavailable: ${chatPreset?.broken ?? 'missing'}`);
  await ctx.enterprisePlatform.installation;
  await ctx.workspaceRegistry.initializeDefault(async () => workspace);
  const origin = ctx.webServer.getOrigin();
  const entries = [];
  ctx.emit(ctx.webServer, 'webserver/entry-url', origin, entries);
  const entry = entries.find(item => item.open);
  if (!entry || new URL(entry.url).origin !== new URL(origin).origin) throw new Error('Missing local DSH browser entry');
  const exchange = await fetch(entry.url, { redirect: 'manual' });
  const cookie = exchange.headers.get('set-cookie');
  if (exchange.status !== 303 || !cookie) throw new Error(`DSH browser authentication exchange failed: ${exchange.status}`);
  const page = await fetch(origin, { headers: { cookie: cookie.split(';', 1)[0] } });
  if (!page.ok || !(await page.text()).includes('__DSH_BOOT__')) throw new Error('Official DSH WebUI HTTP readiness check failed');
  const statusUrl = new URL('/enterprise/api/v1/local/status', origin);
  const unauthorized = await fetch(statusUrl);
  if (unauthorized.status !== 401) throw new Error(`Unexpected anonymous local API status: ${unauthorized.status}`);
  const authorized = await fetch(statusUrl, { headers: { cookie: cookie.split(';', 1)[0] } });
  const versions = { node: process.version, harness: harnessPackage.version, plugin: pluginPackage.version };
  if (!authorized.ok || (await authorized.json()).data.bundleVersion !== versions.plugin) throw new Error('OwnDsh authenticated local API is unavailable');
  await publish({ phase: 'ready', origin, cookie, ...versions, nativeStorage, pid: process.pid });
  process.stderr.write(`OWNDSH_READY ${JSON.stringify({ generation, origin, ...versions })}\n`);
} catch (error) {
  process.stderr.write('OWNDSH_FAILED runtime initialization failed\n');
  await publish({ phase: 'failed', reason: 'runtime initialization failed' });
  setTimeout(() => process.exit(1), 1500);
}
