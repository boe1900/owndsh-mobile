/**
 * [INPUT]: Cordis、真实私有文件 IPC 与单代宿主
 * [OUTPUT]: 回归回调订阅先于浏览器、原始 URI 交接、跨代隔离与取消清理
 * [POS]: 仅验证手机进程边界，业务回调的解析和错误码由插件测试
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Context } from '@deepseek-ai/cordis';
import { mkdtemp, readFile, readdir, writeFile, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createNativeRequester } from './native-request.mjs';
import * as mobile from './host.mjs';

test('host publishes before handoff and delivers only the active callback', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'owndsh-host-'));
  const ctx = new Context();
  t.after(async () => { await ctx.fiber.dispose(); await rm(directory, { recursive: true, force: true }); });
  const request = createNativeRequester({ generation: 'current', runDirectory: directory, pollInterval: 2 });
  const uri = 'com.owndsh.mobile://oauth/callback';
  mobile.configureHost(request, uri);
  await ctx.plugin(mobile);
  const host = ctx.get('owndshHost');
  assert.equal(host.supportsSubprocess, false);
  assert.equal(host.redirect.uri, uri);
  await assert.rejects(host.openBrowser('file:///tmp/untrusted'), /Unsupported/);
  await assert.rejects(host.openBrowser('https://u:p@example.com'), /Unsupported/);
  async function start(timeoutMs = 2000) {
    const controller = new AbortController();
    const ready = Promise.withResolvers();
    const result = host.redirect.receive({ state: 'expected_state', timeoutMs, signal: controller.signal, ready: ready.resolve });
    await ready.promise;
    const [file] = await readdir(directory);
    const event = JSON.parse(await readFile(join(directory, file), 'utf8'));
    assert.equal(event.kind, 'authorization-callback');
    assert.equal(event.state, 'expected_state');
    const path = join(directory, file.replace('.request', '.response'));
    async function respond(data, generation = 'current') {
      await writeFile(path + '.tmp', JSON.stringify({ generation, ok: true, data }));
      await rename(path + '.tmp', path);
    }
    return { result, controller, respond, path };
  }
  const active = await start();
  const raw = uri + '?code=test&state=expected_state';
  await active.respond({ uri: raw });
  assert.equal(await active.result, raw);
  for (const data of [null, {}, { uri: raw, extra: true }]) {
    const invalid = await start();
    const rejected = assert.rejects(invalid.result, /Invalid callback response/);
    await invalid.respond(data);
    await rejected;
  }
  const aborted = await start();
  const failure = assert.rejects(aborted.result, { name: 'AbortError' });
  aborted.controller.abort();
  await failure;
  const next = await start();
  await aborted.respond({ uri: raw });
  assert.notEqual(aborted.path, next.path);
  const rejected = assert.rejects(next.result, { code: 'stale_response' });
  await next.respond({ uri: raw }, 'old');
  await rejected;
  await rm(aborted.path);
  await assert.rejects((await start(60)).result, { name: 'TimeoutError' });
  assert.deepEqual(await readdir(directory), []);
});
