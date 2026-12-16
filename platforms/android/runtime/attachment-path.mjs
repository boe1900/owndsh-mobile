/**
 * [INPUT]: 当前引擎的 DSH_HOME 和 Node 路径
 * [OUTPUT]: 附件存储同步目录时，在应用私有 files 目录停止上溯
 * [POS]: 仅注入 dsh-attachment-local，应用无权打开 Android 系统父目录
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { parse as parsePath, dirname, resolve } from 'node:path';
export * from 'node:path';

export function parse(path) {
  const parsed = parsePath(path);
  if (path === resolve(process.env.DSH_HOME)) parsed.root = dirname(path);
  return parsed;
}
