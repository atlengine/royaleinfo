const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');

const files = {
  '/': ['public/index.html', 'text/html; charset=utf-8'],
  '/styles.css': ['public/styles.css', 'text/css; charset=utf-8'],
  '/app.js': ['public/app.js', 'text/javascript; charset=utf-8'],
  '/cards.json': ['public/cards.json', 'application/json; charset=utf-8'],
  '/local/cards.json': ['local/cards.json', 'application/json; charset=utf-8'],
  '/card-names-ko.json': ['public/card-names-ko.json', 'application/json; charset=utf-8']
};
const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT는 1부터 65535 사이의 정수여야 합니다.');
}

const server = http.createServer(async (req, res) => {
  const route = new URL(req.url, 'http://localhost').pathname;
  const entry = files[route];
  if (req.method !== 'GET' || !entry) {
    res.writeHead(404).end('Not found');
    return;
  }
  try {
    const content = await fs.readFile(path.join(__dirname, entry[0]));
    res.writeHead(200, { 'Content-Type': entry[1], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosiff' });
    res.end(content);
  } catch (error) {
    if (error.code === 'ENOENT') {
      res.writeHead(404).end('Not found');
    } else {
      console.error(`파일 읽기 실패 (${route}):`, error);
      res.writeHead(500).end('Internal server error');
    }
  }
});

if (require.main === module) {
  server.listen(port, '127.0.0.1', () => {
    console.log(`Royaleinfo 실행 중: http://localhost:${port}`);
  });
}

module.exports = server;
