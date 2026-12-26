import http from 'node:http';
import path from 'node:path';
import { readFileSync, statSync } from 'node:fs';
import { docs, href, config } from '../src/content.mjs';
import { mime } from '../src/assets.mjs';

const args = process.argv.slice(2);
const port = Number(args[0] === '--port' ? args[1] : args[0]?.replace(/^--port=/,'') ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Expected a port from 1 to 65535');
const origin = 'http://localhost:' + port;
function handle(req, res) {
  res.setHeader('X-Content-Type-Options','nosniff');
  try {
    const request = new URL(req.url, origin);
    const name = decodeURIComponent(request.pathname);
    if (name === config.basePath && name) return res.writeHead(301,{ Location:href('') }).end();
    if (!name.startsWith(href('')) || /[\\:\x00]/.test(name) || name.split('/').includes('..')) throw Error();
    let file = path.join(docs, name.slice(href('').length));
    if (statSync(file).isDirectory()) {
      if (!name.endsWith('/')) return res.writeHead(301,{ Location: request.pathname + '/' + request.search }).end();
      file = path.join(file,'index.html');
    }
    const data = readFileSync(file);
    const type = mime(file);
    res.writeHead(200,{ 'Content-Type': type + (/^(text\/|application\/xml)/.test(type) ? '; charset=utf-8' : '') });
    res.end(data);
  } catch {
    res.writeHead(404,{ 'Content-Type':'text/html; charset=utf-8' });
    res.end(readFileSync(path.join(docs,'404.html')));
  }
}
const server = http.createServer(handle);
server.listen(port,'localhost', () => {
  console.log('Serving ' + origin + href(''));
  const second = http.createServer(handle);
  second.on('error', err => {
    if (!['EADDRNOTAVAIL','EAFNOSUPPORT','EADDRINUSE'].includes(err.code)) throw err;
  });
  second.listen(port, server.address().family === 'IPv6' ? '127.0.0.1' : '::1');
});

