/**
 * [INPUT]: 双端精简安装中的 owndsh-plugin、werift 与 Node Worker
 * [OUTPUT]: 验证两个插件 Worker 仅用回环地址协商 WebRTC 并双向传输二进制数据
 * [POS]: 共享载荷的远程直连回归，不依赖业务账号、外部 ICE 服务或桌面原生库
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import assert from 'node:assert/strict';
import { on } from 'node:events';
import test from 'node:test';
import { Worker } from 'node:worker_threads';

function peer(t) {
  const entry = new URL('./peer-worker.js', import.meta.resolve('owndsh-plugin'));
  const worker = new Worker(entry, {
    env: {}, execArgv: [],
    workerData: { bindIPv4: '127.0.0.1', iceServers: [], counters: new Int32Array(new SharedArrayBuffer(8)) },
  });
  const messages = on(worker, 'message', { signal: t.signal });
  t.after(() => worker.terminate());
  return {
    send: message => worker.postMessage(message),
    async receive(kind) {
      const { value: [message] } = await messages.next();
      assert.equal(message.kind, kind);
      return message;
    },
  };
}

test('mobile plugin negotiates a local WebRTC channel and transfers bytes both ways', { timeout: 20000 }, async t => {
  const caller = peer(t);
  const host = peer(t);
  caller.send({ kind: 'offer' });
  const offer = await caller.receive('description');
  host.send({ kind: 'answer', sdp: offer.sdp });
  const answer = await host.receive('description');
  caller.send({ kind: 'accept', sdp: answer.sdp });
  await caller.receive('description');
  await Promise.all([caller, host].map(worker => worker.receive('open')));
  for (const [from, to] of [[caller, host], [host, caller]]) {
    const bytes = Uint8Array.of(0, 127, 128, 255);
    from.send({ kind: 'send', bytes });
    assert.deepEqual((await to.receive('message')).bytes, bytes);
  }
});
