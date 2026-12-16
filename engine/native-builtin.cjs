/**
 * [INPUT]: Node Mobile 启动时开启的 --expose-internals
 * [OUTPUT]: 为 DSH 加载器提供 Node 内置模块解析
 * [POS]: 替代桌面专用 node-addon-require-builtin 二进制
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
exports.requireBuiltin = require;
