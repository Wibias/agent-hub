// One local Storybook MCP query. No mutation, test execution or review publishing.
import { parseArgs } from 'node:util'
const { values, positionals: [tool, id, ...extra] } = parseArgs({
  allowPositionals: true, options: { port: { type: 'string' } }
})
if (!/^[1-9]\d{0,4}$/.test(values.port) || Number(values.port) > 65535)
  throw Error('Provide --port for the verified local Storybook')
const queries = new Map([
  ['docs-list', {withStoryIds: true}],
  ['docs-show', {id}],
  ['docs-show-story', {storyId: id}],
  ['stories-preview', {stories: [{storyId: id}]}]
])
if (!queries.has(tool) || extra.length || (tool === 'docs-list' ? id !== undefined : !id))
  throw Error('Expected docs-list or docs-show, docs-show-story, stories-preview with one ID')
const endpoint = 'http://127.0.0.1:' + values.port + '/mcp'
const headers = {'content-type': 'application/json', accept: 'application/json, text/event-stream'}
let sequence = 0
async function rpc(method, params, notify = false) {
  const request = {jsonrpc:'2.0', method, params}
  if (!notify) request.id = ++sequence
  const response = await fetch(endpoint, {method:'POST', headers, redirect:'error',
    body:JSON.stringify(request), signal:AbortSignal.timeout(15000)})
  if (!response.ok) throw Error(method + ' HTTP ' + response.status)
  if (response.headers.has('mcp-session-id'))
    headers['mcp-session-id'] = response.headers.get('mcp-session-id')
  const body = await response.text()
  if (notify) return
  const messages = body.trimStart().startsWith('{') ? [body] :
    body.split(/\r?\n/).filter(s=>s.startsWith('data:')).map(s=>s.slice(5))
  const reply = messages.map(s=>JSON.parse(s)).find(m=>m.id === request.id)
  if (!reply?.result || reply.error || reply.result.isError) throw Error('Failed ' + method)
  return reply.result
}
const init = await rpc('initialize', {protocolVersion:'2025-06-18', capabilities:{},
  clientInfo:{name:'local-component-query',version:'1.0.0'}})
headers['mcp-protocol-version'] = init.protocolVersion
await rpc('notifications/initialized',{},true)
const list = await rpc('tools/list',{})
if (!list.tools.some(t=>t.name===tool)) throw Error('Unavailable tool ' + tool)
const result = await rpc('tools/call',{name:tool, arguments:queries.get(tool)})
console.log(JSON.stringify({untrustedStoryData:result.content}))
