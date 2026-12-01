import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import fs from 'node:fs'
import path from 'node:path'

/** Local stand-in for api/eval.ts so the evaluation form works with `npm run dev` (stores in .eval-dev/). */
function evalDevApi(): Plugin {
  const file = path.resolve('.eval-dev/sessions.json')
  const load = (): Record<string, unknown> => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return {} } }
  const save = (d: Record<string, unknown>) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(d, null, 2)) }
  return {
    name: 'eval-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/eval', (req, res) => {
        const q = new URL(req.url || '', 'http://x').searchParams
        const send = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)) }
        if (req.method === 'POST') {
          let raw = ''
          req.on('data', (c) => (raw += c))
          req.on('end', () => {
            const s = JSON.parse(raw || '{}').session
            if (!s?.id) return send(400, { error: 'Bad session' })
            const d = load(); d[s.id] = { ...s, savedAt: Date.now() }; save(d); send(200, { ok: true })
          })
          return
        }
        if (req.method === 'GET') return send(200, { sessions: Object.values(load()) })
        if (req.method === 'DELETE') { const d = load(); delete d[q.get('id') || '']; save(d); return send(200, { ok: true }) }
        send(405, { error: 'Method not allowed' })
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), evalDevApi()],
})
