// Membuka folder situs/ di komputer ini: node alat/server.mjs lalu buka http://127.0.0.1:4173
// Mendukung Range, karena Safari di iPhone tidak memutar video tanpa itu.
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const port = Number(process.argv[2]) || 4173;
const akar = fileURLToPath(new URL('../situs', import.meta.url));
const jenis = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
  '.mp4': 'video/mp4', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8',
};

createServer((req, res) => {
  try {
    let berkas = normalize(join(akar, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (berkas !== akar && !berkas.startsWith(akar + sep)) throw 0;
    if (statSync(berkas).isDirectory()) berkas = join(berkas, 'index.html');
    const { size } = statSync(berkas);
    const kepala = { 'content-type': jenis[extname(berkas)] ?? 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-cache' };
    const [, a, b] = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '') ?? [];
    if (a || b) {
      const dari = a ? +a : Math.max(size - +b, 0), sampai = a && b ? Math.min(+b, size - 1) : size - 1;
      if (dari > sampai) return void res.writeHead(416, { 'content-range': `bytes */${size}` }).end();
      res.writeHead(206, { ...kepala, 'content-range': `bytes ${dari}-${sampai}/${size}`, 'content-length': sampai - dari + 1 });
      createReadStream(berkas, { start: dari, end: sampai }).pipe(res);
    } else {
      res.writeHead(200, { ...kepala, 'content-length': size });
      createReadStream(berkas).pipe(res);
    }
  } catch {
    res.writeHead(404).end('Tidak ada');
  }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`));
