/**
 * [INPUT]: 原生请求传输、系统回调地址、排他文件发布原语
 * [OUTPUT]: 通过 Cordis 提供企业插件所需的系统能力
 * [POS]: 只负责浏览器与系统 IPC 交接，授权协议和连接策略由插件持有
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { publishExclusive } from './native-storage.mjs';

export const name = 'mobile-host';
let host;

export function configureHost(request, authorizationCallbackUri) {
  if (host) throw new Error('Mobile host already configured');
  host = { request, authorizationCallbackUri };
}

export function apply(ctx) {
  const { request, authorizationCallbackUri } = host;
  ctx.provide('owndshHost', {
    supportsSubprocess: false,
    publishExclusive,
    async openBrowser(url, signal) {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error('Unsupported browser URL');
      await request('browser', { url }, signal);
    },
    redirect: authorizationCallbackUri && {
      uri: authorizationCallbackUri,
      async receive({ state, signal, timeoutMs, ready }) {
        const data = await request('authorization-callback', { state }, signal, { timeoutMs, onPublished: ready })
          .catch(error => {
            if (error.code === 'timeout') throw new DOMException('Callback timed out', 'TimeoutError');
            throw error;
          });
        if (!data || typeof data.uri !== 'string' || Object.keys(data).length !== 1) throw new Error('Invalid callback response');
        return data.uri;
      },
    },
  });
}
