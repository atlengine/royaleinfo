const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const server = require('../server');

test('이동한 공개 파일과 로컬 카드 경로를 제공한다', async (t) => {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const [route, file] of [
    ['/', 'public/index.html'],
    ['/app.js', 'public/app.js'],
    ['/styles.css', 'public/styles.css'],
    ['/cards.json', 'public/cards.json'],
    ['/card-names-ko.json', 'public/card-names-ko.json']
  ]) {
    const response = await fetch(`${base}${route}`);
    assert.equal(response.status, 200, route);
    const expected = await fs.readFile(path.join(__dirname, '..', file));
    assert.ok(Buffer.from(await response.arrayBuffer()).equals(expected), route);
  }
  const localResponse = await fetch(`${base}/local/cards.json`);
  try {
    const local = await fs.readFile(path.join(__dirname, '..', 'local', 'cards.json'));
    assert.equal(localResponse.status, 200);
    assert.ok(Buffer.from(await localResponse.arrayBuffer()).equals(local));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    assert.equal(localResponse.status, 404);
  }
  assert.equal((await fetch(`${base}/scripts/update-cards.js`)).status, 404);
});
