import http from 'node:http'
import { WebSocketServer } from 'ws'
import { talk } from '../server/talk.js'

/** One live line per person. The Sarvam key stays here and never reaches the browser. */
const server = http.createServer((_req, res) => { res.statusCode = 426; res.end('This is a live line. Open Dabba instead.') })
new WebSocketServer({ server, maxPayload: 64 * 1024 }).on('connection', talk)

export default server
