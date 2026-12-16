/**
 * [INPUT]: Android 宿主适配器、真实 DSH 附件服务与锁定的 Sharp WASM
 * [OUTPUT]: 验证原子发布、名称冲突、图片压缩、校验和重开后的读取
 * [POS]: 构建时仅模拟 Android 排他发布系统调用，验证上游依赖变化
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import assert from 'node:assert/strict';
import { linkSync, unlinkSync } from 'node:fs';
import { chmod, link, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, parse } from 'node:path';
import test from 'node:test';
import { Context } from '@deepseek-ai/cordis';
import { parse as parseYaml } from 'yaml';
import { installPlatformRuntime } from './index.mjs';

let publications = 0;
const { patch } = installPlatformRuntime({
  publishExclusive(source, target) {
    publications++;
    try { linkSync(source, target); unlinkSync(source); return 0; }
    catch (error) { return -error.errno; }
  },
});
const { default: LocalAttachments } = await import('@deepseek-ai/dsh-attachment-local');
const config = parseYaml(await readFile(patch, 'utf8')).find(row => row.id === 'attachment-local').config;

async function openStore(t, home, options = {}) {
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(LocalAttachments, { ...config, dshHome: home, ...options });
  return ctx.get('attachments');
}
async function privateHome(t) {
  const home = await mkdtemp(join(tmpdir(), 'android-home-'));
  const previous = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  t.after(async () => {
    if (previous === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previous;
    await rm(home, { recursive: true, force: true });
  });
  return home;
}

test('private root and source-consuming publication stay scoped to the intended imports', async t => {
  const home = await privateHome(t);
  const paths = await import('./attachment-path.mjs');
  assert.equal(paths.parse(home).root, dirname(home));
  assert.deepEqual(paths.parse(tmpdir()), parse(tmpdir()));
  assert.equal((await import('node:fs/promises')).link, link);
  assert.notEqual((await import('node:path')).parse(home).root, dirname(home));
  const file = join(home, 'source');
  const target = join(home, 'target');
  await writeFile(file, 'A');
  await writeFile(target, 'B');
  const aliases = await import('./attachment-fs.mjs');
  await assert.rejects(aliases.link(file, target), { code: 'EEXIST' });
  assert.equal(await readFile(file, 'utf8'), 'A');
  assert.equal(await readFile(target, 'utf8'), 'B');
  assert.deepEqual((await readdir(home)).sort(), ['source', 'target']);
});

test('DSH retains streamed bytes and independent aliases across duplicate uploads and restarts', async t => {
  const home = await privateHome(t);
  const store = await openStore(t, home);
  const before = publications;
  const bytes = Buffer.from([0, 3, 255]);
  async function* stream() { yield bytes.subarray(0, 1); yield bytes.subarray(1); }
  const [a, b, duplicate] = await Promise.all(['a.txt', 'b.txt', 'a.txt'].map(name =>
    store.saveFileStream({ name, data: stream() })));
  assert.ok(publications > before);
  assert.equal(a.attachmentId, b.attachmentId);
  assert.deepEqual(a, duplicate);
  const again = await openStore(t, home);
  const file = again.fileHostPath(a);
  assert.notEqual(file, again.fileHostPath(b));
  await chmod(file, 0o600);
  await writeFile(file, 'bad');
  await assert.rejects(store.saveFile({ name: a.name, data: bytes }), { code: 'ATTACHMENT_CORRUPT' });
  const chunks = [];
  for await (const chunk of again.readFileStream(b)) chunks.push(chunk);
  assert.deepEqual(Buffer.concat(chunks), bytes);
  assert.deepEqual(await readdir(join(store.root, 'tmp')), []);
});

test('DSH uses matching Sharp WASM to normalize images and reopen history', async t => {
  const home = await privateHome(t);
  const require = createRequire(import.meta.url);
  const sharp = require('sharp');
  assert.equal(sharp.versions.sharp, require('@img/sharp-wasm32/package').version);
  assert.ok(sharp.versions.emscripten);
  const store = await openStore(t, home, { normalizedImageMaxDimension: 64 });
  assert.equal(store.imageCompressionConcurrency, 1);
  const again = await openStore(t, home);
  for (const format of ['png', 'jpeg', 'webp', 'gif']) {
    const data = await sharp({ create: { width: 200, height: 100, channels: 3, background: 'red' } })
      .toFormat(format).toBuffer();
    const ref = await store.saveImage({ name: 'sample.' + format, data, mediaType: 'image/' + format });
    assert.equal(ref.width, 64);
    assert.equal(ref.height, 32);
    const saved = await again.readImage(JSON.parse(JSON.stringify(ref)));
    assert.equal(saved.data.length, ref.bytes);
    assert.equal((await sharp(saved.data).metadata()).width, 64);
  }
  const bad = { data: Buffer.from('broken'), mediaType: 'image/png' };
  await assert.rejects(store.saveImage(bad), { code: 'INVALID_IMAGE' });
  assert.deepEqual(await readdir(join(store.root, 'tmp')), []);
});
