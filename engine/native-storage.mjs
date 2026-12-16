/**
 * [INPUT]: 依赖 宿主显式配置的官方 flock Node-API 库与原子发布原语及 Node fs
 * [OUTPUT]: 装载共享文件锁与宿主的排他发布实现，并实测锁争用/释放和发布冲突后字节不变
 * [POS]: mobile 持久化系统调用边界；不替代 DSH SessionWriteLease、JSONL 或 fs 授权语义
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { link, mkdtemp, open, readFile, rm, writeFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { getSystemErrorName } from 'node:util';
import assert from 'node:assert/strict';
let flockBinding;
let publication;
let publish;
function loadBinding(path) {
  const binding = { exports: {} };
  process.dlopen(binding, path);
  return binding.exports;
}
export async function configureNativeStorage(config) {
  if (publication) throw new Error('Native storage already configured');
  flockBinding = loadBinding(config.flockPath);
  publication = config.publication;
  const runtime = publication === 'renameat2'
    ? (await import('./platform/index.mjs')).installPlatformRuntime(loadBinding(config.publishPath))
    : { publishExclusive: link };
  publish = runtime.publishExclusive;
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === '@deepseek-ai/node-addon-system/flock') return { url: import.meta.url, shortCircuit: true };
      if (specifier === 'node-addon-require-builtin') return { url: new URL('./native-builtin.cjs', import.meta.url).href, shortCircuit: true };
      return nextResolve(specifier, context);
    },
  });
  return runtime.patch;
}
export async function tryLockExclusive(fd) {
  const errno = await new Promise(resolve => flockBinding.tryLock(fd, resolve));
  if (errno) throw Object.assign(new Error('Exclusive lock failed'), { code: getSystemErrorName(-errno), errno, syscall: 'flock' });
}
export async function publishExclusive(source, target) {
  if (!publication) throw new Error('Native storage is not configured');
  return publish(source, target);
}
export async function verifyNativeStorage(directory) {
  const { tryLockExclusive } = await import('@deepseek-ai/node-addon-system/flock');
  const test = await mkdtemp(join(directory, 'storage-'));
  try {
    const lock = join(test, 'session.lock');
    const first = await open(lock, 'w'); const second = await open(lock, 'w');
    try {
      await tryLockExclusive(first.fd);
      await assert.rejects(tryLockExclusive(second.fd), error => error.code === 'EAGAIN' || error.code === 'EWOULDBLOCK');
      await first.close();
      await tryLockExclusive(second.fd);
    } finally { await first.close(); await second.close(); }
    await writeFile(join(test, 'first'), 'first');
    await writeFile(join(test, 'second'), 'second');
    await publishExclusive(join(test, 'first'), join(test, 'published'));
    await assert.rejects(publishExclusive(join(test, 'second'), join(test, 'published')), { code: 'EEXIST' });
    assert.equal(await readFile(join(test, 'published'), 'utf8'), 'first');
    assert.equal(await readFile(join(test, 'second'), 'utf8'), 'second');
  } finally { await rm(test, { recursive: true, force: true }); }
  return `flock+${publication}`;
}
