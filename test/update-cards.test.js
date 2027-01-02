const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { updateCards, readToken } = require('../scripts/update-cards');

async function setup(t, tags = ['#2PP']) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'royaleinfo-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const playersFile = path.join(directory, 'players.json');
  await fs.writeFile(playersFile, JSON.stringify(tags));
  return { playersFile, file: path.join(directory, 'cards.json'), token: 'secret', log() {} };
}

test('목록의 플레이어 태그를 인코딩하고 카드 원본을 저장한다', async (t) => {
  const options = await setup(t, [' #2pp ']);
  const player = { name: 'Test', tag: '#2PP', expLevel: 10, trophies: 123, cards: [{ id: 1, name: 'Knight', level: 2 }], supportCards: [{ id: 2, name: 'Tower Princess', level: 3 }] };
  const [result] = await updateCards({
    ...options,
    fetch: async (url, request) => {
      assert.equal(url, 'https://proxy.royaleapi.dev/v1/players/%232PP');
      assert.equal(request.headers.Authorization, 'Bearer secret');
      return { ok: true, json: async () => player };
    }
  });
  assert.deepEqual(result.cards, [...player.cards, ...player.supportCards].map((card) => ({ ...card, mastery: null })));
  assert.deepEqual(JSON.parse(await fs.readFile(options.file, 'utf8')), { players: [result] });
  assert.ok(!JSON.stringify(result).includes('secret'));
});

test('목록의 플레이어만 순서대로 갱신하고 기존 데이터는 보존한다', async (t) => {
  const options = await setup(t, ['#8YY', '#2PP']);
  const previous = { player: { name: 'First', tag: '#2PP' }, cards: [{ id: 1 }] };
  const unlisted = { player: { name: 'Unlisted', tag: '#9YY' }, cards: [{ id: 2 }] };
  await fs.writeFile(options.file, JSON.stringify({ players: [previous, unlisted] }));
  const requests = [];
  const result = await updateCards({
    ...options,
    fetch: async (url) => {
      const tag = decodeURIComponent(url.split('/').pop());
      requests.push(tag);
      return { ok: true, json: async () => ({ name: `Updated ${tag}`, tag, cards: [] }) };
    }
  });
  assert.deepEqual(requests, ['#8YY', '#2PP']);
  assert.deepEqual(result.map((entry) => entry.player.tag), requests);
  const saved = JSON.parse(await fs.readFile(options.file, 'utf8'));
  assert.deepEqual(saved.players.map((entry) => entry.player.name), ['Updated #2PP', 'Unlisted', 'Updated #8YY']);
  assert.deepEqual(saved.players[1], unlisted);
});

test('기존 단일 플레이어 형식을 보존하고 새 플레이어를 추가한다', async (t) => {
  const options = await setup(t, ['#8YY']);
  const previous = { player: { name: 'First', tag: '#2PP' }, cards: [{ id: 1 }] };
  await fs.writeFile(options.file, JSON.stringify(previous));
  await updateCards({ ...options, fetch: async () => ({ ok: true, json: async () => ({ name: 'Second', tag: '#8YY', cards: [] }) }) });
  const saved = JSON.parse(await fs.readFile(options.file, 'utf8'));
  assert.deepEqual(saved.players[0], previous);
  assert.equal(saved.players[1].player.tag, '#8YY');
});

test('내부 이름이 다른 카드의 마스터리도 매칭하고 태스크 수치로 추정하지 않는다', async (t) => {
  const options = await setup(t);
  const [result] = await updateCards({
    ...options,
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

test('요청 실패 시 중단하고 완료된 플레이어의 데이터는 유지한다', async (t) => {
  const options = await setup(t, ['#2PP', '#8YY', '#9YY']);
  const calls = [];
  await assert.rejects(updateCards({
    ...options,
    fetch: async (url) => {
      const tag = decodeURIComponent(url.split('/').pop());
      calls.push(tag);
      return tag === '#2PP'
        ? { ok: true, json: async () => ({ name: 'First', tag, cards: [] }) }
        : { ok: false, status: 403 };
    }
  }), /1명 완료.*403/);
  assert.deepEqual(calls, ['#2PP', '#8YY']);
  const saved = JSON.parse(await fs.readFile(options.file, 'utf8'));
  assert.deepEqual(saved.players.map((entry) => entry.player.tag), ['#2PP']);
});

test('잘못된 응답이나 기존 카드 데이터는 기존 파일을 보존한다', async (t) => {
  const options = await setup(t);
  await fs.writeFile(options.file, 'previous');
  await assert.rejects(updateCards({ ...options, fetch: async () => ({ ok: false, status: 403 }) }), /403/);
  for (const player of [{}, { name: 'Test', tag: '#2PP', cards: [], supportCards: {} }, { name: 'Other', tag: '#8YY', cards: [] }]) {
    await assert.rejects(updateCards({ ...options, fetch: async () => ({ ok: true, json: async () => player }) }), /플레이어/);
  }
  await assert.rejects(updateCards({
    ...options,
    fetch: async () => ({ ok: true, json: async () => ({ name: 'Test', tag: '#2PP', cards: [] }) })
  }), /기존 cards.json/);
  assert.equal(await fs.readFile(options.file, 'utf8'), 'previous');
});

test('목록과 토큰을 검증한 후에만 요청한다', async (t) => {
  const options = await setup(t);
  const noRequest = async () => assert.fail('API 요청이 발생하면 안 됩니다.');
  for (const [tags, error] of [
    [[], /하나 이상/],
    [['#2PP', '#2pp'], /중복/],
    [['#2PP', 'invalid-tag'], /올바르지 않은/],
    [[42], /문자열/],
    [{ players: ['#2PP'] }, /하나 이상/]
  ]) {
    await fs.writeFile(options.playersFile, JSON.stringify(tags));
    await assert.rejects(updateCards({ ...options, fetch: noRequest }), error);
  }
  await fs.writeFile(options.playersFile, '{');
  await assert.rejects(updateCards({ ...options, fetch: noRequest }), /players.json을 읽을 수 없습니다/);
  await fs.writeFile(options.playersFile, '["#2PP"]');
  await assert.rejects(updateCards({ ...options, token: '', fetch: noRequest }), /CLASH_ROYALE_API_TOKEN/);
  await fs.unlink(options.playersFile);
  await assert.rejects(updateCards({ ...options, fetch: noRequest }), /ENOENT/);
});

test('명령행 플레이어 태그를 거부한다', () => {
  for (const args of [['#2PP'], ['-local', '#2PP'], ['--local']]) {
    const result = spawnSync(process.execPath, [path.join(__dirname, '../scripts/update-cards.js'), ...args], { encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /players.json/);
  }
});

test('-local은 로컬 파일만 갱신하고 기본 명령은 공개 파일을 갱신한다', async (t) => {
  const options = await setup(t);
  const directory = path.dirname(options.file);
  const script = path.join(directory, 'scripts', 'update-cards.js');
  const mockFetch = path.join(directory, 'mock-fetch.js');
  const localFile = path.join(directory, 'local', 'cards.json');
  const localHtml = path.join(directory, 'local', 'index.html');
  const publicFile = path.join(directory, 'public', 'cards.json');
  const playersFile = path.join(directory, 'scripts', 'players.json');
  const previous = { player: { name: 'Previous', tag: '#8YY' }, cards: [] };
  await fs.mkdir(path.dirname(script));
  await fs.mkdir(path.dirname(publicFile));
  await fs.copyFile(path.join(__dirname, '../scripts/update-cards.js'), script);
  await fs.copyFile(path.join(__dirname, '../public/index.html'), path.join(directory, 'public/index.html'));
  await fs.copyFile(path.join(__dirname, '../public/card-names-ko.json'), path.join(directory, 'public/card-names-ko.json'));
  await fs.writeFile(playersFile, JSON.stringify(['#2PP']));
  await fs.writeFile(mockFetch, `global.fetch = async (url) => {
    const tag = decodeURIComponent(url.split('/').pop());
    if (tag === '#8YY') return { ok: false, status: 403 };
    return { ok: true, json: async () => ({ name: 'Updated $& </script><script>alert(1)</script>', tag, cards: [] }) };
  };\n`);
  const original = JSON.stringify({ players: [previous] });
  await fs.writeFile(publicFile, original);
  const run = (...args) => spawnSync(process.execPath, ['--require', mockFetch, script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, CLASH_ROYALE_API_TOKEN: 'test-token' }
  });

  const localResult = run('-local');
  assert.equal(localResult.status, 0, localResult.stderr);
  assert.equal(await fs.readFile(publicFile, 'utf8'), original);
  const local = JSON.parse(await fs.readFile(localFile, 'utf8'));
  assert.deepEqual(local.players.map((entry) => entry.player.tag), ['#2PP']);
  const html = await fs.readFile(localHtml, 'utf8');
  assert.match(html, /href="\.\.\/public\/styles\.css"/);
  assert.match(html, /src="\.\.\/public\/app\.js"/);
  const embedded = html.match(/<script type="application\/json" id="local-cards-data">(.*?)<\/script>/s);
  assert.ok(embedded);
  assert.deepEqual(JSON.parse(embedded[1]), local);
  assert.ok(!html.includes('</script><script>alert(1)'));
  const names = html.match(/<script type="application\/json" id="local-card-names">(.*?)<\/script>/s);
  assert.ok(names);
  assert.deepEqual(JSON.parse(names[1]), JSON.parse(await fs.readFile(path.join(directory, 'public/card-names-ko.json'), 'utf8')));

  local.players.push(previous);
  await fs.writeFile(localFile, JSON.stringify(local));
  const secondLocalResult = run('-local');
  assert.equal(secondLocalResult.status, 0, secondLocalResult.stderr);
  const updatedLocal = await fs.readFile(localFile, 'utf8');
  assert.deepEqual(JSON.parse(updatedLocal).players.map((entry) => entry.player.tag), ['#2PP', '#8YY']);
  const updatedHtml = await fs.readFile(localHtml, 'utf8');
  assert.deepEqual(JSON.parse(updatedHtml.match(/id="local-cards-data">(.*?)<\/script>/s)[1]), JSON.parse(updatedLocal));

  const defaultResult = run();
  assert.equal(defaultResult.status, 0, defaultResult.stderr);
  assert.deepEqual(JSON.parse(await fs.readFile(publicFile, 'utf8')).players.map((entry) => entry.player.tag), ['#8YY', '#2PP']);
  assert.equal(await fs.readFile(localFile, 'utf8'), updatedLocal);
  assert.equal(await fs.readFile(localHtml, 'utf8'), updatedHtml);

  await fs.writeFile(playersFile, JSON.stringify(['#2PP', '#8YY']));
  const failedResult = run('-local');
  assert.equal(failedResult.status, 1);
  assert.match(failedResult.stderr, /1명 완료.*403/);
  const partialData = JSON.parse(await fs.readFile(localFile, 'utf8'));
  const partialHtml = await fs.readFile(localHtml, 'utf8');
  assert.deepEqual(JSON.parse(partialHtml.match(/id="local-cards-data">(.*?)<\/script>/s)[1]), partialData);

  await fs.unlink(path.join(directory, 'public/index.html'));
  const generationFailure = run('-local');
  assert.equal(generationFailure.status, 1);
  assert.match(generationFailure.stderr, /1명 완료.*ENOENT/);
  assert.equal(await fs.readFile(localHtml, 'utf8'), partialHtml);
});

test('.env의 키를 읽고 환경 변수를 우선하며 잘못된 설정을 알린다', async (t) => {
  const options = await setup(t);
  const file = path.join(path.dirname(options.file), '.env');
  await fs.writeFile(file, 'CLASH_ROYALE_API_TOKEN="file-token"\n');
  assert.equal(await readToken(file, {}), 'file-token');
  assert.equal(await readToken(file, { CLASH_ROYALE_API_TOKEN: 'env-token' }), 'env-token');
  await fs.writeFile(file, 'CLASH_ROYALE_API_TOKEN="unclosed\n');
  await assert.rejects(readToken(file, {}), /따옴표/);
});
