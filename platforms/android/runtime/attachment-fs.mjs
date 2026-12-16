/**
 * [INPUT]: DSH 已写完的附件、别名目标和 Android 排他发布原语
 * [OUTPUT]: 创建不覆盖目标、保留源文件的独立副本
 * [POS]: Android 禁止硬链接，只有附件模块需要源文件在发布后仍可用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { constants, copyFile, open, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { publishExclusive } from './index.mjs';
export * from 'node:fs/promises';

export async function link(source, target) {
  // DSH 会自行删除暂存文件，也会给已持久化的只读对象新增别名。
  const temporary = join(dirname(target), '.' + randomUUID() + '.tmp');
  await copyFile(source, temporary, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE);
  try {
    const file = await open(temporary, 'r');
    try { await file.sync(); } finally { await file.close(); }
    await publishExclusive(temporary, target);
  } finally {
    await rm(temporary, { force: true });
  }
}
