import react from '@vitejs/plugin-react'
import { WebSocketServer } from 'ws'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/** `npm run dev` serves the same live line and photo reader that api/ serves on Vercel. */
const live = (): Plugin => ({
  name: 'dabba-live',
  configureServer(server) {
    Object.assign(process.env, loadEnv('development', process.cwd(), ['SARVAM_', 'ANTHROPIC_API_KEY', 'PHOTO_']))
    const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 })
    server.middlewares.use('/api/see', (req, res) => { void server.ssrLoadModule('/server/see-http.ts').then((m) => (m as typeof import('./server/see-http')).see(req, res)).catch((e) => { console.warn('see', String(e).slice(0, 200)); res.statusCode = 500; res.end() }) })
    server.httpServer?.on('upgrade', (req, socket, head) => {
      if (new URL(req.url ?? '/', 'http://x').pathname !== '/api/live') return
      // Load the code first: a line that opens before anyone is listening loses its first words.
      void server.ssrLoadModule('/server/talk.ts').then((m) => wss.handleUpgrade(req, socket, head, (ws) => (m as typeof import('./server/talk')).talk(ws, req))).catch((e) => { console.warn('live', String(e).slice(0, 200)); socket.destroy() })
    })
  },
})

export default defineConfig({
  plugins: [react(), live()],
  server: { port: 5187, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
})
