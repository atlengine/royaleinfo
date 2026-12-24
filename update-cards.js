const fs = require('node:fs/promises');
const path = require('node:path');

const DATA_FILE = path.join(__dirname, 'cards.json');
const ENV_FILE = path.join(__dirname, '.env');
// Original API base URL is https://api.clashroyale.com/v1
const API_BASE_URL = 'https://proxy.royaleapi.dev/v1';
// Some mastery badges use internal card names rather than the displayed names.
const masteryNames = {
  26000001: 'Archer',
  26000025: 'SkeletonWarriors',
  26000030: 'IceSpirits',
  26000031: 'FireSpirits',
  26000033: 'ZapMachine',
  26000035: 'RageBarbarian',
  26000038: 'IceGolemite',
  26000040: 'BlowdartGoblin',
  26000043: 'AngryBarbarians',
  26000045: 'AxeMan',
  26000046: 'Assassin',
  26000048: 'DarkWitch',
  26000050: 'Ghost',
  26000052: 'MiniSparkys',
  26000054: 'MovingCannon',
  26000056: 'SkeletonBalloon',
  26000057: 'DartBarrell',
  26000062: 'EliteArcher',
  26000083: 'WitchMother',
  26000101: 'GiantBuffer',
  27000010: 'FirespiritHut',
  28000011: 'Log',
  28000015: 'BarbLog',
  28000016: 'Heal',
  28000017: 'Snowball'
};

function withMastery(cards, badges) {
  const normalize = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const mastery = new Map(
    (badges || []).filter((badge) => typeof badge.name === 'string' && badge.name.startsWith('Mastery'))
      .map((badge) => [normalize(badge.name.slice(7)), badge])
  );
  return cards.map((card) => {
    const badge = mastery.get(normalize(masteryNames[card.id] || card.name));
    return {
      ...card,
      mastery: badge && Number.isInteger(badge.level) && badge.level >= 0
        ? { level: badge.level, maxLevel: badge.maxLevel ?? null }
        : null
    };
  });
}

async function readToken(file = ENV_FILE, env = process.env) {
  if (env.CLASH_ROYALE_API_TOKEN !== undefined) return env.CLASH_ROYALE_API_TOKEN;
  let contents;
  try {
    contents = await fs.readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw error;
  }
  const lines = contents.split(/\r?\n/).filter((line) => /^\s*CLASH_ROYALE_API_TOKEN\s*=/.test(line));
  if (lines.length > 1) throw new Error('.env에 CLASH_ROYALE_API_TOKEN이 중복되어 있습니다.');
  if (!lines.length) return '';
  let value = lines[0].slice(lines[0].indexOf('=') + 1).trim();
  if (value.startsWith('"') || value.startsWith("'")) {
    const quote = value[0];
    if (!value.endsWith(quote) || value.length < 2) throw new Error('.env의 API 키 따옴표를 확인하세요.');
    value = value.slice(1, -1);
  }
  return value;
}

function isPlayerData(data) {
  return data && data.player && typeof data.player.name === 'string' &&
    typeof data.player.tag === 'string' && Array.isArray(data.cards);
}

async function readPlayers(file) {
  let contents;
  try {
    contents = await fs.readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  let data;
  try {
    data = JSON.parse(contents);
  } catch (error) {
    throw new Error(`기존 cards.json을 읽을 수 없습니다: ${error.message}`);
  }
  if (isPlayerData(data)) return [data];
  if (data && Array.isArray(data.players) && data.players.every(isPlayerData)) return data.players;
  throw new Error('기존 cards.json의 플레이어 데이터 형식이 올바르지 않습니다.');
}

async function updateCards(tag, token, options = {}) {
  const normalizedTag = (tag || '').trim().replace(/^#/, '').toUpperCase();
  if (!/^[0289PYLQGRJCUV]+$/.test(normalizedTag)) {
    throw new Error('올바른 플레이어 태그를 입력하세요. 예: #2PP');
  }
  if (!token || !token.trim()) {
    throw new Error('.env 또는 환경 변수에 CLASH_ROYALE_API_TOKEN을 설정하세요.');
  }

  const request = options.fetch || fetch;
  const response = await request(
    `${API_BASE_URL}/players/${encodeURIComponent(`#${normalizedTag}`)}`,
    { headers: { Authorization: `Bearer ${token.trim()}`, Accept: 'application/json' } }
  );
  if (!response.ok) {
    const reasons = {
      403: 'API 토큰 또는 RoyaleAPI proxy 허용 IP 설정을 확인하세요.',
      404: '플레이어 태그를 찾을 수 없습니다.',
      429: '요청이 너무 많습니다. 잠시 후 다시 시도하세요.'
    };
    throw new Error(`API 요청 실패 (${response.status}). ${reasons[response.status] || '잠시 후 다시 시도하세요.'}`);
  }

  const player = await response.json();
  if (!player || !Array.isArray(player.cards) || (player.supportCards != null && !Array.isArray(player.supportCards)) || (player.badges != null && !Array.isArray(player.badges)) || typeof player.name !== 'string' || typeof player.tag !== 'string') {
    throw new Error('API가 예상하지 못한 플레이어 데이터를 반환했습니다.');
  }
  const data = {
    updatedAt: new Date().toISOString(),
    player: {
      name: player.name,
      tag: player.tag,
      expLevel: player.expLevel,
      trophies: player.trophies,
      clan: player.clan ? { name: player.clan.name, badgeId: player.clan.badgeId } : null
    },
    cards: withMastery([...player.cards, ...(player.supportCards || [])], player.badges)
  };
  const file = options.file || DATA_FILE;
  const players = await readPlayers(file);
  const index = players.findIndex((entry) => entry.player.tag.toUpperCase() === data.player.tag.toUpperCase());
  if (index === -1) players.push(data);
  else players[index] = data;
  const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    await fs.writeFile(temporary, `${JSON.stringify({ players }, null, 2)}\n`, { flag: 'wx' });
    await fs.rename(temporary, file);
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch((cleanupError) => {
      console.error(`임시 파일 삭제 실패: ${cleanupError.message}`);
    });
    throw error;
  }
  return data;
}

if (require.main === module) {
  readToken()
    .then((token) => updateCards(process.argv[2] || process.env.CLASH_ROYALE_PLAYER_TAG, token))
    .then((data) => console.log(`${data.player.name} (${data.player.tag}) 카드 ${data.cards.length}개를 cards.json에 저장했습니다.`))
    .catch((error) => {
      console.error(`카드 수집 실패: ${error.message}`);
      process.exitCode = 1;
    });
}

module.exports = { updateCards, readToken, readPlayers };
