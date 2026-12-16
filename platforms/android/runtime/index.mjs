/**
 * [INPUT]: Android 原子发布库、锁定的 Sharp WASM 依赖和官方 DSH 模块路径
 * [OUTPUT]: 向需要的模块提供平台实现和 Android 专属配置
 * [POS]: Android 宿主基础设施，保留 DSH 上传、持久化、图像处理与会话协议
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { getSystemErrorName } from 'node:util';

let publisher;

export async function publishExclusive(source, target) {
  const errno = publisher(source, target);
  if (errno) throw Object.assign(new Error('Atomic publication failed'), {
    code: getSystemErrorName(-errno), errno, syscall: 'renameat2',
  });
}

export function installPlatformRuntime(binding) {
  if (publisher) throw new Error('Android runtime already configured');
  publisher = binding.publishExclusive;
  const dsh = name => import.meta.resolve('@deepseek-ai/dsh-' + name);
  const publications = new Set(['session-persistence-jsonl', 'fs-local', 'skill-filesystem'].map(dsh));
  const attachments = dsh('attachment-local');
  const sharp = new URL('.', import.meta.resolve('sharp')).href;
  const wasm = new Map(['sharp.node', 'versions'].map(name => {
    const id = '@img/sharp-wasm32/' + name;
    return [id, import.meta.resolve(id)];
  }));
  registerHooks({
    resolve(specifier, context, next) {
      const parent = context.parentURL;
      if (specifier === 'node:fs/promises' && publications.has(parent)) {
        return { url: new URL('./publish.mjs', import.meta.url).href, shortCircuit: true };
      }
      if (parent === attachments) {
        if (specifier === 'node:fs/promises') return { url: new URL('./attachment-fs.mjs', import.meta.url).href, shortCircuit: true };
        if (specifier === 'node:path') return { url: new URL('./attachment-path.mjs', import.meta.url).href, shortCircuit: true };
      }
      if (wasm.has(specifier) && parent?.startsWith(sharp)) return { url: wasm.get(specifier), shortCircuit: true };
      return next(specifier, context);
    },
  });
  return { publishExclusive, patch: fileURLToPath(new URL('./platform.patch.yml', import.meta.url)) };
}
