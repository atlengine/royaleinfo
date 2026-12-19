const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { updateCards, readToken } = require('../update-cards');

test('플레이어 태그를 인코딩하고 카드 원본을 저장한다', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'royaleinfo-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'cards.json');
  const player = { name: 'Test', tag: '#2PP', expLevel: 10, trophies: 123, cards: [{ id: 1, name: 'Knight', level: 2, iconUrls: { medium: 'https://example.com/card.png' } }], supportCards: [{ id: 2, name: 'Tower Princess', level: 3 }] };
  const result = await updateCards(' #2pp ', ' secret ', {
    file,
    fetch: async (url, options) => {
      assert.equal(url, 'https://proxy.royaleapi.dev/v1/players/%232PP');
      assert.equal(options.headers.Authorization, 'Bearer secret');
      return { ok: true, json: async () => player };
    }
  });
  assert.deepEqual(result.cards, [...player.cards, ...player.supportCards].map((card) => ({ ...card, mastery: null })));
  assert.deepEqual(JSON.parse(await fs.readFile(file, 'utf8')), { players: [result] });
  assert.ok(!JSON.stringify(result).includes('secret'));
});

test('기존 단일 플레이어를 보존하면서 추가하고 같은 태그만 갱신한다', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'royaleinfo-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'cards.json');
  const previous = { player: { name: 'First', tag: '#2PP' }, cards: [{ id: 1 }] };
  await fs.writeFile(file, JSON.stringify(previous));
  const fetchPlayer = (name, tag) => async () => ({ ok: true, json: async () => ({ name, tag, cards: [] }) });
  await updateCards('8YY', 'token', { file, fetch: fetchPlayer('Second', '#8YY') });
  let saved = JSON.parse(await fs.readFile(file, 'utf8'));
  assert.equal(saved.players.length, 2);
  assert.deepEqual(saved.players[0], previous);
  await updateCards('2PP', 'token', { file, fetch: fetchPlayer('Updated', '#2PP') });
  saved = JSON.parse(await fs.readFile(file, 'utf8'));
  assert.deepEqual(saved.players.map((entry) => entry.player.name), ['Updated', 'Second']);
});

test('내부 이름이 다른 카드의 마스터리도 매칭하고 태스크 수치로 추정하지 않는다', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'royaleinfo-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const result = await updateCards('2PP', 'token', {
    file: path.join(directory, 'cards.json'),
    fetch: async () => ({ ok: true, json: async () => ({
      name: 'Test', tag: '#2PP',
      cards: [
        { id: 26000000, name: 'Knight' },
        { id: 26000001, name: 'Archers' },
        { id: 28000015, name: 'Barbarian Barrel' },
        { id: 26000101, name: 'Rune Giant' },
        { id: 26000003, name: 'Giant' }
      ],
      badges: [
        { name: 'MasteryKnight', level: 4, maxLevel: 10, progress: 4, target: 5 },
        { name: 'MasteryArcher', level: 2, maxLevel: 10 },
        { name: 'MasteryBarbLog', level: 1, maxLevel: 10 },
        { name: 'MasteryGiantBuffer', level: 0, maxLevel: 10 },
        { name: 'BattleWins', level: 8 }
      ]
    }) })
  });
  assert.deepEqual(result.cards.map((card) => card.mastery), [
    { level: 4, maxLevel: 10 }, { level: 2, maxLevel: 10 }, { level: 1, maxLevel: 10 },
    { level: 0, maxLevel: 10 }, null
  ]);
});

test('요청 실패나 잘못된 응답은 기존 파일을 보존한다', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'royaleinfo-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'cards.json');
  await fs.writeFile(file, 'previous');
  await assert.rejects(updateCards('2PP', 'token', { file, fetch: async () => ({ ok: false, status: 403 }) }), /403/);
  await assert.rejects(updateCards('2PP', 'token', { file, fetch: async () => ({ ok: true, json: async () => ({}) }) }), /예상하지 못한/);
  await assert.rejects(updateCards('2PP', 'token', { file, fetch: async () => ({ ok: true, json: async () => ({ name: 'Test', tag: '#2PP', cards: [], supportCards: {} }) }) }), /예상하지 못한/);
  await assert.rejects(updateCards('2PP', 'token', { file, fetch: async () => ({ ok: true, json: async () => ({ name: 'Test', tag: '#2PP', cards: [] }) }) }), /기존 cards.json/);
  assert.equal(await fs.readFile(file, 'utf8'), 'previous');
});

test('잘못된 태그와 누락된 토큰을 거부한다', async () => {
  await assert.rejects(updateCards('invalid-tag', 'token'), /태그/);
  await assert.rejects(updateCards('2PP', ''), /CLASH_ROYALE_API_TOKEN/);
});

test('.env의 키를 읽고 환경 변수를 우선하며 잘못된 설정을 알린다', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'royaleinfo-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const file = path.join(directory, '.env');
  await fs.writeFile(file, 'CLASH_ROYALE_API_TOKEN="file-token"\n');
  assert.equal(await readToken(file, {}), 'file-token');
  assert.equal(await readToken(file, { CLASH_ROYALE_API_TOKEN: 'env-token' }), 'env-token');
  await fs.writeFile(file, 'CLASH_ROYALE_API_TOKEN="unclosed\n');
  await assert.rejects(readToken(file, {}), /따옴표/);
});
