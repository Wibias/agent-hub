const version = '2026-07-28';
const prefix = 'io.modelcontextprotocol/';

// One immutable workspace per process. Chat identity and approval never come
// from request metadata. Both transports use the existing tool dispatcher.
export function withMemoryDiscovery(dispatch) {
  return async (request) => {
    const meta = request?.params?._meta;
    const requested = meta?.[prefix + 'protocolVersion'];
    if (requested === undefined || !Object.hasOwn(request, 'id')
        || request.jsonrpc !== '2.0' || typeof request.method !== 'string') {
      return dispatch(request);
    }
    const { id, method } = request;
    if (requested !== version) {
      return { jsonrpc: '2.0', id, error: {
        code: -32022, message: 'Unsupported protocol version',
        data: { supported: [version], requested },
      } };
    }
    const { serverInfo, instructions } = (await dispatch({
      jsonrpc: '2.0', id, method: 'initialize',
    })).result;
    const complete = (result) => ({ jsonrpc: '2.0', id, result: {
      ...result, resultType: 'complete', _meta: { [prefix + 'serverInfo']: serverInfo },
    } });
    if (method === 'server/discover') {
      return complete({
        supportedVersions: [version], capabilities: { tools: {} }, instructions,
        ttlMs: 60000, cacheScope: 'private',
      });
    }
    if (!['ping', 'tools/list', 'tools/call'].includes(method)) {
      return { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } };
    }
    const response = await dispatch(request);
    return response?.result ? complete(response.result) : response;
  };
}
