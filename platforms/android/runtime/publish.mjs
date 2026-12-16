/**
 * [INPUT]: Node 文件系统与 Android renameat2(RENAME_NOREPLACE)
 * [OUTPUT]: 仅向使用临时文件排他发布的 DSH 模块提供替代原语
 * [POS]: 原语会消耗源文件，禁止用作全局硬链接实现
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
export * from 'node:fs/promises';
export { publishExclusive as link } from './index.mjs';
