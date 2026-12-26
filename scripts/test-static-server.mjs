import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve('out')
if (!existsSync(path.join(root, 'index.html'))) throw new Error('Build the static site with npm run build before browser testing')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.webm': 'video/webm', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.txt': 'text/plain' }
const server = createServer((request, response) => {
    try {
        const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
        let file = path.resolve(root, '.' + pathname)
        if (file !== root && !file.startsWith(root + path.sep)) {
            response.writeHead(403).end()
            return
        }
        if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html')
        if (!existsSync(file) || !statSync(file).isFile()) {
            // GitHub Pages answers an unknown address with the file /404.html.
            const notFound = path.join(root, '404.html')
            if (!existsSync(notFound)) {
                response.writeHead(404).end()
                return
            }
            response.writeHead(404, { 'Content-Type': types['.html'] })
            createReadStream(notFound).pipe(response)
            return
        }
        const { size } = statSync(file)
        const headers = { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream', 'Accept-Ranges': 'bytes' }
        // One range, as the real host answers it. A browser needs this to play
        // a clip again from its beginning.
        const range = request.headers.range?.match(/^bytes=(?:(\d+)-(\d*)|-(\d+))$/)
        if (!range) {
            response.writeHead(200, { ...headers, 'Content-Length': size })
            createReadStream(file).pipe(response)
            return
        }
        const [, first, last, suffix] = range
        const start = suffix ? Math.max(size - Number(suffix), 0) : Number(first)
        const end = last ? Math.min(Number(last), size - 1) : size - 1
        if (start > end) {
            response.writeHead(416, { 'Content-Range': `bytes */${size}` }).end()
            return
        }
        response.writeHead(206, { ...headers, 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${size}` })
        createReadStream(file, { start, end }).pipe(response)
    } catch {
        response.writeHead(400).end()
    }
})
if (!process.env.PORTFOLIO_TEST_PORT) throw new Error('PORTFOLIO_TEST_PORT is required')
server.listen(Number(process.env.PORTFOLIO_TEST_PORT), '127.0.0.1')
process.on('SIGTERM', () => server.close())
process.on('SIGINT', () => server.close())
