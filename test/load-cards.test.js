const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const vm = require('node:vm');

async function loadWithResponses(responses) {
  const requests = [];
  const parsed = [];
  const errors = [];
  const elements = new Map();
  const element = () => ({
    addEventListener() {},
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, element());
      return elements.get(selector);
    }
  });
  const document = {
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, element());
      return elements.get(selector);
    },
    querySelectorAll() { return []; },
    addEventListener() {}
  };
  const source = await fs.readFile(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
  const context = {
    document,
    window: { matchMedia: () => element(), addEventListener() {} },
    console: { error: (...args) => errors.push(args) },
    fetch: async (url) => {
      requests.push(url);
      if (url === './card-names-ko.json') return { ok: true, json: async () => ({}) };
      const status = responses[url];
      assert.notEqual(status, undefined, `Unexpected request: ${url}`);
      return {
        status,
        ok: status >= 200 && status < 300,
        json: async () => {
          parsed.push(url);
          return { players: [] };
        }
      };
    }
  };
  vm.runInNewContext(source, context);
  await new Promise((resolve) => setImmediate(resolve));
  return { requests, parsed, errors };
}

test('로컬 카드 데이터가 있으면 기본 파일 대신 사용한다', async () => {
  const { requests, parsed, errors } = await loadWithResponses({ './local/cards.json': 200 });
  assert.ok(requests.includes('./local/cards.json'));
  assert.ok(!requests.includes('./cards.json'));
  assert.deepEqual(parsed, ['./local/cards.json']);
  assert.equal(errors.length, 0);
});

test('로컬 카드 데이터가 없으면 기본 파일을 사용한다', async () => {
  const { requests, parsed, errors } = await loadWithResponses({
    './local/cards.json': 404,
    './cards.json': 200
  });
  assert.ok(requests.includes('./cards.json'));
  assert.deepEqual(parsed, ['./cards.json']);
  assert.equal(errors.length, 0);
});

test('로컬 카드 데이터 요청 오류는 기본 파일로 숨기지 않는다', async () => {
  const { requests, parsed, errors } = await loadWithResponses({ './local/cards.json': 500 });
  assert.ok(!requests.includes('./cards.json'));
  assert.deepEqual(parsed, []);
  assert.equal(errors.length, 1);
  assert.match(errors[0][1].message, /500/);
});
