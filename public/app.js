const rows = document.querySelector('#card-rows');
const mobileRows = document.querySelector('#mobile-cards');
const masteryCards = document.querySelector('#mastery-cards');
const masteryTooltip = document.querySelector('#mastery-tooltip');
const listView = document.querySelector('#list-view');
const masteryView = document.querySelector('#mastery-view');
const empty = document.querySelector('#empty-state');
const search = document.querySelector('#search');
const filter = document.querySelector('#rarity-filter');
const minLevelFilter = document.querySelector('#min-level-filter');
const minMasteryFilter = document.querySelector('#min-mastery-filter');
const playerSelect = document.querySelector('#player-select');
const mobileSort = document.querySelector('#mobile-sort');
const mobileSortDirection = document.querySelector('#mobile-sort-direction');
const mobileLayout = window.matchMedia('(max-width: 600px)');
const rarityNames = { common: '일반', rare: '희귀', epic: '영웅', legendary: '전설', champion: '챔피언' };
const rarityOrder = { common: 0, rare: 1, epic: 2, legendary: 3, champion: 4 };
const levelOffsets = { common: 0, rare: 2, epic: 5, legendary: 8, champion: 10 };
const percentageFormatter = new Intl.NumberFormat('ko-KR', { style: 'percent', maximumFractionDigits: 0 });
// Copies needed for the next upgrade, indexed by API level minus one.
// https://supercell.com/en/games/clashroyale/blog/news/coming-in-the-next-update/
const upgradeCounts = {
  common: [2, 4, 10, 20, 50, 100, 200, 400, 800, 1000, 1500, 2500, 3500, 5500, 7500],
  rare: [2, 4, 10, 20, 50, 100, 200, 300, 400, 550, 750, 1000, 1400],
  epic: [2, 4, 10, 20, 30, 50, 70, 100, 130, 180],
  legendary: [2, 4, 6, 9, 12, 14, 20],
  champion: [2, 5, 8, 11, 15]
};
let cards = [];
let sortKey = 'masteryLevel';
let sortDirection = -1;
let hasData = false;
let players = [];
let koreanNames = {};
let imagePreview;
let previewIcon;
let tooltipCard;

function hideMasteryTooltip() {
  if (tooltipCard) tooltipCard.removeAttribute('aria-describedby');
  tooltipCard = null;
  masteryTooltip.hidden = true;
}

function positionMasteryTooltip() {
  const cardRect = tooltipCard.getBoundingClientRect();
  const tooltipRect = masteryTooltip.getBoundingClientRect();
  const gap = 8;
  const left = Math.max(gap, Math.min(cardRect.left, window.innerWidth - tooltipRect.width - gap));
  const below = cardRect.bottom + gap;
  const top = below + tooltipRect.height <= window.innerHeight - gap
    ? below
    : Math.max(gap, cardRect.top - tooltipRect.height - gap);
  masteryTooltip.style.left = `${left}px`;
  masteryTooltip.style.top = `${top}px`;
}

function showMasteryTooltip(tile, card) {
  hideMasteryTooltip();
  tooltipCard = tile;
  const name = koreanNames[card.id] ? `${koreanNames[card.id]} (${card.name || '이름 없음'})` : card.name || '이름 없음';
  const masteryLevel = card.mastery?.level;
  masteryTooltip.textContent = `${name}\n레벨: ${number(gameLevel(card, 'level'))}\n엘릭서: ${number(card.elixirCost)}\n마스터리 레벨: ${Number.isInteger(masteryLevel) && masteryLevel >= 0 ? number(masteryLevel) : '—'}`;
  masteryTooltip.hidden = false;
  tile.setAttribute('aria-describedby', masteryTooltip.id);
  positionMasteryTooltip();
}

function masteryCard(card) {
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.className = 'mastery-tile';
  const masteryLevel = card.mastery?.level;
  if (Number.isInteger(masteryLevel) && masteryLevel >= 0) {
    tile.dataset.level = String(masteryLevel);
    tile.dataset.tier = masteryLevel >= 7 ? 'gold' : masteryLevel >= 4 ? 'silver' : 'blue';
  }
  tile.setAttribute('aria-label', koreanNames[card.id] || card.name || '이름 없음');
  const frame = document.createElement('span');
  frame.className = 'mastery-frame';
  const art = document.createElement('span');
  art.className = 'mastery-art';
  const iconUrl = card.iconUrls?.medium;
  if (typeof iconUrl === 'string' && /^https:\/\//i.test(iconUrl)) {
    const icon = document.createElement('img');
    icon.src = iconUrl;
    icon.alt = '';
    icon.loading = 'lazy';
    art.append(icon);
  } else {
    const placeholder = document.createElement('span');
    placeholder.className = 'mastery-placeholder';
    placeholder.textContent = '✦';
    art.append(placeholder);
  }
  frame.append(art);
  tile.append(frame);
  if (Number.isInteger(masteryLevel) && masteryLevel >= 4) {
    const star = document.createElement('span');
    star.className = 'mastery-star';
    star.setAttribute('aria-hidden', 'true');
    tile.append(star);
  }
  const badge = document.createElement('span');
  badge.className = 'mastery-badge';
  badge.textContent = Number.isInteger(masteryLevel) && masteryLevel >= 0 ? number(masteryLevel) : '—';
  badge.setAttribute('aria-hidden', 'true');
  tile.append(badge);
  tile.addEventListener('mouseenter', () => showMasteryTooltip(tile, card));
  tile.addEventListener('mouseleave', () => {
    if (document.activeElement !== tile) hideMasteryTooltip();
  });
  tile.addEventListener('focus', () => showMasteryTooltip(tile, card));
  tile.addEventListener('click', () => {
    if (masteryTooltip.hidden) showMasteryTooltip(tile, card);
  });
  tile.addEventListener('blur', () => {
    if (tooltipCard === tile) hideMasteryTooltip();
  });
  return tile;
}

function setView(isMastery) {
  hideImagePreview();
  hideMasteryTooltip();
  listView.setAttribute('aria-pressed', String(!isMastery));
  masteryView.setAttribute('aria-pressed', String(isMastery));
  document.querySelector('.collection').classList.toggle('is-mastery-view', isMastery);
  document.querySelector('.table-wrap > table').hidden = isMastery;
  mobileRows.hidden = isMastery;
  masteryCards.hidden = !isMastery;
}

function text(selector, value) {
  document.querySelector(selector).textContent = value;
}

function number(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString('ko-KR') : '—';
}

function hideImagePreview() {
  previewIcon = null;
  if (imagePreview) imagePreview.hidden = true;
}

function positionImagePreview() {
  const iconRect = previewIcon.getBoundingClientRect();
  const previewRect = imagePreview.getBoundingClientRect();
  const gap = 8;
  const right = iconRect.right + gap;
  const left = right + previewRect.width <= window.innerWidth - gap
    ? right
    : Math.max(gap, iconRect.left - previewRect.width - gap);
  imagePreview.style.left = `${left}px`;
  imagePreview.style.top = `${Math.max(gap, Math.min(iconRect.top, window.innerHeight - previewRect.height - gap))}px`;
}

function showImagePreview(icon) {
  if (mobileLayout.matches || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (!imagePreview) {
    imagePreview = document.createElement('img');
    imagePreview.className = 'card-image-preview';
    imagePreview.alt = '';
    imagePreview.setAttribute('aria-hidden', 'true');
    imagePreview.hidden = true;
    document.body.append(imagePreview);
  }
  previewIcon = icon;
  imagePreview.hidden = true;
  imagePreview.onload = () => {
    if (previewIcon !== icon || !icon.isConnected || mobileLayout.matches) return;
    imagePreview.hidden = false;
    positionImagePreview();
  };
  imagePreview.onerror = () => {
    hideImagePreview();
    console.error('카드 이미지 미리보기를 불러오지 못했습니다:', icon.src);
  };
  imagePreview.src = icon.currentSrc || icon.src;
}

function gameLevel(card, field) {
  const value = card[field];
  if (!Object.hasOwn(levelOffsets, card.rarity) || typeof value !== 'number' || !Number.isFinite(value)) return null;
  return value + levelOffsets[card.rarity];
}

function requiredCopies(card) {
  if (!Object.hasOwn(upgradeCounts, card.rarity) || !Number.isInteger(card.level) || card.level < 1) return null;
  return upgradeCounts[card.rarity][card.level - 1] ?? null;
}

function isMaxed(card) {
  return Number.isInteger(card.level) && card.level > 0 && card.level === card.maxLevel;
}

function upgradeProgress(card, required = requiredCopies(card)) {
  return required > 0 && typeof card.count === 'number' && Number.isFinite(card.count) && card.count >= 0
    ? card.count / required
    : null;
}

function cell(row, value, label) {
  const td = document.createElement('td');
  td.textContent = value;
  td.dataset.label = label;
  row.append(td);
  return td;
}

function mobileCard(row) {
  const card = document.createElement('article');
  card.className = 'mobile-card';
  const heading = document.createElement('div');
  heading.className = 'mobile-card-header';
  heading.append(
    row.cells[0].firstElementChild.cloneNode(true),
    row.cells[1].firstElementChild.cloneNode(true)
  );
  card.append(heading);

  const details = document.createElement('dl');
  details.className = 'mobile-card-details';
  const compactLabels = {
    '레벨': 'Level',
    '엘릭서': 'Elixir',
    '마스터리 레벨': 'Mastery'
  };
  for (const source of Array.from(row.cells).slice(2, 5)) {
    const detail = document.createElement('div');
    detail.className = 'mobile-card-detail';
    const label = document.createElement('dt');
    label.textContent = compactLabels[source.dataset.label] || source.dataset.label;
    label.title = source.dataset.label;
    const value = document.createElement('dd');
    value.className = source.className;
    value.title = source.title;
    for (const child of source.childNodes) value.append(child.cloneNode(true));
    detail.append(label, value);
    details.append(detail);
  }
  card.append(details);
  return card;
}

function compareCards(a, b) {
  let aValue = a[sortKey];
  let bValue = b[sortKey];
  if (sortKey === 'rarity') {
    aValue = rarityOrder[aValue] ?? 99;
    bValue = rarityOrder[bValue] ?? 99;
  }
  if (sortKey === 'masteryLevel') {
    aValue = a.mastery?.level;
    bValue = b.mastery?.level;
  }
  if (sortKey === 'level') {
    aValue = gameLevel(a, 'level');
    bValue = gameLevel(b, 'level');
  }
  if (aValue == null && bValue != null) return 1;
  if (aValue != null && bValue == null) return -1;
  if (aValue != null && bValue != null) {
    const comparison = typeof aValue === 'number' && typeof bValue === 'number'
      ? aValue - bValue
      : String(aValue).localeCompare(String(bValue), 'ko', { sensitivity: 'base', numeric: true });
    if (comparison) return comparison * sortDirection;
  }
  const aMaxed = isMaxed(a);
  const bMaxed = isMaxed(b);
  if (aMaxed !== bMaxed) return aMaxed ? -1 : 1;
  if (aMaxed) return 0;
  const aProgress = upgradeProgress(a);
  const bProgress = upgradeProgress(b);
  if (aProgress == null && bProgress != null) return 1;
  if (aProgress != null && bProgress == null) return -1;
  return aProgress != null && bProgress != null ? (aProgress - bProgress) * sortDirection : 0;
}

function matchesMasteryFilter(card, value) {
  const level = card.mastery?.level;
  if (value === 'missing') return !Number.isInteger(level) || level < 0;
  const maximum = Number(value);
  const existingLevel = card.mastery ? level : 0;
  return !maximum || (Number.isInteger(existingLevel) && existingLevel <= maximum);
}

function render() {
  hideImagePreview();
  hideMasteryTooltip();
  const query = search.value.trim().toLocaleLowerCase();
  const minimumLevel = Number(minLevelFilter.value);
  const visible = cards.filter((card) => {
    const level = gameLevel(card, 'level');
    return [card.name || '', koreanNames[card.id] || ''].some((name) => String(name).toLocaleLowerCase().includes(query)) &&
      (!filter.value || card.rarity === filter.value) &&
      (!minimumLevel || (level != null && level >= minimumLevel)) &&
      matchesMasteryFilter(card, minMasteryFilter.value);
  });
  visible.sort(compareCards);

  rows.replaceChildren();
  mobileRows.replaceChildren();
  masteryCards.replaceChildren();
  for (const card of visible) {
    masteryCards.append(masteryCard(card));
    const row = document.createElement('tr');
    const nameCell = cell(row, '', '카드');
    const wrapper = document.createElement('div');
    wrapper.className = 'card-cell';
    const iconUrl = card.iconUrls && card.iconUrls.medium;
    let icon;
    if (typeof iconUrl === 'string' && /^https:\/\//i.test(iconUrl)) {
      icon = document.createElement('img');
      icon.className = 'card-image';
      icon.src = iconUrl;
      icon.alt = '';
      icon.loading = 'lazy';
      icon.addEventListener('mouseenter', () => showImagePreview(icon));
      icon.addEventListener('mouseleave', hideImagePreview);
    } else {
      icon = document.createElement('span');
      icon.className = 'card-placeholder';
      icon.textContent = '✦';
    }
    const maxed = isMaxed(card);
    const required = requiredCopies(card);
    const progress = upgradeProgress(card, required);
    const percentage = progress != null ? ` (${percentageFormatter.format(progress)})` : '';
    const quantityText = maxed
      ? `${number(card.count)} · MAX`
      : `${number(card.count)} / ${number(required)}${percentage}`;
    const title = document.createElement('div');
    title.className = 'card-name';
    title.textContent = card.name || '이름 없음';
    const koreanTitle = document.createElement('div');
    koreanTitle.className = 'card-name-ko';
    koreanTitle.lang = 'ko';
    koreanTitle.textContent = koreanNames[card.id] || '번역 미등록';
    const quantity = document.createElement('div');
    quantity.className = 'card-quantity';
    quantity.textContent = quantityText;
    quantity.title = `${quantityText} · ${maxed
      ? '최대 레벨 카드'
      : required == null ? '다음 레벨 강화에 필요한 수량을 확인할 수 없습니다.' : '보유 장수 / 다음 레벨 강화에 필요한 장수 (골드 제외)'}`;
    if (maxed || (required != null && typeof card.count === 'number' && card.count >= required)) {
      quantity.classList.add('quantity-ready');
    }
    const names = document.createElement('div');
    names.append(title, koreanTitle, quantity);
    wrapper.append(icon, names);
    nameCell.append(wrapper);
    const rarity = document.createElement('span');
    rarity.className = `rarity rarity-${Object.hasOwn(rarityNames, card.rarity) ? card.rarity : 'unknown'}`;
    rarity.textContent = rarityNames[card.rarity] || card.rarity || '—';
    cell(row, '', '등급').append(rarity);
    const level = cell(row, '', '레벨');
    const levelValue = document.createElement('span');
    levelValue.className = 'level-value';
    levelValue.textContent = number(gameLevel(card, 'level'));
    level.title = Object.hasOwn(levelOffsets, card.rarity)
      ? '게임 내 현재 레벨'
      : '알 수 없는 등급이므로 게임 내 레벨로 변환할 수 없습니다.';
    level.append(levelValue);
    cell(row, number(card.elixirCost), '엘릭서').className = 'elixir-value';
    const masteryLevel = card.mastery?.level;
    const mastery = cell(row, '', '마스터리 레벨');
    if (Number.isInteger(masteryLevel) && masteryLevel >= 0) {
      const blocks = document.createElement('div');
      blocks.className = 'mastery-blocks';
      blocks.dataset.level = String(masteryLevel);
      blocks.setAttribute('role', 'img');
      blocks.setAttribute('aria-label', `마스터리 레벨 ${masteryLevel}, 7칸 중 ${Math.min(masteryLevel, 7)}칸 완료`);
      blocks.title = `마스터리 레벨 ${masteryLevel}`;
      for (let index = 0; index < 7; index++) {
        const block = document.createElement('span');
        block.className = `mastery-block${index < masteryLevel ? ' is-filled' : ''}`;
        block.setAttribute('aria-hidden', 'true');
        blocks.append(block);
      }
      mastery.append(blocks);
    } else {
      mastery.textContent = '—';
      mastery.title = '수집된 마스터리 배지가 없습니다. 데이터를 갱신해 주세요. 배지가 없는 경우 레벨을 추정하지 않습니다.';
    }
    cell(row, number(card.starLevel), '스타 레벨');
    rows.append(row);
    mobileRows.append(mobileCard(row));
  }
  text('#card-count', number(cards.length));
  text('#result-count', `총 ${number(visible.length)}장의 카드${visible.length !== cards.length ? ` / ${number(cards.length)}장` : ''}`);
  empty.hidden = visible.length > 0;
  if (hasData && visible.length === 0) {
    empty.querySelector('strong').textContent = cards.length ? '검색 결과가 없어요' : '보유 카드가 없어요';
    empty.querySelector('p').textContent = cards.length ? '검색어나 등급·레벨·마스터리 필터를 변경해 보세요.' : 'API에서 반환된 카드가 없습니다.';
    empty.querySelector('code').hidden = true;
  }
}

function showPlayer(data) {
  hasData = true;
  cards = data.cards;
  search.value = '';
  filter.replaceChildren(new Option('모든 등급', ''));
  minLevelFilter.replaceChildren(new Option('모든 레벨', ''));
  minMasteryFilter.replaceChildren(new Option('모든 마스터리', ''), new Option('마스터리 미획득', 'missing'));
  const highestLevel = Math.max(1, ...cards.flatMap((card) =>
    [gameLevel(card, 'level'), gameLevel(card, 'maxLevel')].filter((level) => Number.isInteger(level) && level > 0)
  ));
  for (let level = 1; level <= highestLevel; level++) {
    minLevelFilter.add(new Option(`${level}레벨 이상`, String(level)));
  }
  const highestMastery = Math.max(1, ...cards.flatMap((card) =>
    [card.mastery?.level, card.mastery?.maxLevel].filter((level) => Number.isInteger(level) && level > 0)
  ));
  for (let level = 1; level <= highestMastery; level++) {
    minMasteryFilter.add(new Option(`마스터리 ${level} 이하`, String(level)));
  }
  text('#player-name', data.player.name || '이름 없음');
  text('#player-tag', data.player.tag || '# —');
  text('#player-clan', data.player.clan?.name || '클랜 없음');
  text('#trophies', number(data.player.trophies));
  text('#king-level', number(data.player.expLevel));
  text('#total-cards', number(cards.length));
  const rarities = [...new Set(cards.map((card) => card.rarity).filter(Boolean))];
  text('#rarity-count', number(rarities.length));
  text('#mastery-count', number(cards.filter((card) => card.mastery?.level != null).length));
  const date = new Date(data.updatedAt);
  text('#updated-at', Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }).format(date));
  rarities.sort((a, b) => (rarityOrder[a] ?? 99) - (rarityOrder[b] ?? 99) || a.localeCompare(b));
  for (const rarity of rarities) {
    const option = document.createElement('option');
    option.value = rarity;
    option.textContent = rarityNames[rarity] || rarity;
    filter.append(option);
  }
  render();
}

async function loadCards() {
  try {
    const localCards = document.querySelector('#local-cards-data');
    const localNames = document.querySelector('#local-card-names');
    let data;
    if (localCards || localNames) {
      if (!localCards || !localNames) throw new Error('로컬 HTML의 데이터가 누락되었습니다.');
      data = JSON.parse(localCards.textContent);
      koreanNames = JSON.parse(localNames.textContent);
    } else {
      const [response, namesResponse] = await Promise.all([
        fetch('./local/cards.json', { cache: 'no-store' }).then((localResponse) =>
          localResponse.status === 404 ? fetch('./cards.json', { cache: 'no-store' }) : localResponse
        ),
        fetch('./card-names-ko.json', { cache: 'no-store' })
      ]);
      if (response.status === 404) return;
      if (!response.ok) throw new Error(`데이터 요청 실패 (${response.status})`);
      if (!namesResponse.ok) throw new Error(`한글 카드명 요청 실패 (${namesResponse.status})`);
      koreanNames = await namesResponse.json();
      data = await response.json();
    }
    if (!koreanNames || typeof koreanNames !== 'object' || Array.isArray(koreanNames) ||
      Object.values(koreanNames).some((name) => typeof name !== 'string' || !name.trim())) {
      throw new Error('한글 카드명 데이터 형식이 올바르지 않습니다.');
    }
    const isPlayerData = (entry) => entry && entry.player && typeof entry.player.name === 'string' &&
      typeof entry.player.tag === 'string' && Array.isArray(entry.cards);
    players = isPlayerData(data) ? [data] : data?.players;
    if (!Array.isArray(players) || !players.every(isPlayerData)) throw new Error('카드 데이터 형식이 올바르지 않습니다.');
    if (!players.length) return;
    playerSelect.replaceChildren();
    players.forEach((entry, index) => {
      playerSelect.add(new Option(`${entry.player.name} (${entry.player.tag})`, String(index)));
    });
    playerSelect.disabled = false;
    showPlayer(players[0]);
  } catch (error) {
    console.error('카드 데이터를 불러오지 못했습니다:', error);
    empty.querySelector('strong').textContent = '카드 데이터를 불러오지 못했어요';
    empty.querySelector('p').textContent = `${error.message} 카드 데이터와 실행 환경을 확인하세요.`;
    empty.querySelector('code').hidden = true;
  }
}

playerSelect.addEventListener('change', () => showPlayer(players[Number(playerSelect.value)]));
listView.addEventListener('click', () => setView(false));
masteryView.addEventListener('click', () => setView(true));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') hideMasteryTooltip();
});
window.addEventListener('scroll', () => {
  if (previewIcon && imagePreview && !imagePreview.hidden) positionImagePreview();
  if (tooltipCard && !masteryTooltip.hidden) positionMasteryTooltip();
}, true);
window.addEventListener('resize', () => {
  hideImagePreview();
  hideMasteryTooltip();
});
search.addEventListener('input', render);
filter.addEventListener('change', render);
minLevelFilter.addEventListener('change', render);
minMasteryFilter.addEventListener('change', render);
function defaultSortDirection(key) {
  return key === 'name' ? 1 : -1;
}

function setSort(key, direction) {
  if (mobileLayout.matches && key === 'starLevel') {
    key = 'name';
    direction = 1;
  }
  sortKey = key;
  sortDirection = direction;
  document.querySelectorAll('th[data-sort]').forEach((header) => {
    header.removeAttribute('aria-sort');
    header.querySelector('button span').textContent = '↕';
  });
  const activeHeader = document.querySelector(`th[data-sort="${sortKey}"]`);
  if (activeHeader) {
    activeHeader.setAttribute('aria-sort', sortDirection === 1 ? 'ascending' : 'descending');
    activeHeader.querySelector('button span').textContent = sortDirection === 1 ? '↑' : '↓';
  }
  if ([...mobileSort.options].some((option) => option.value === sortKey)) {
    mobileSort.value = sortKey;
  }
  mobileSortDirection.textContent = sortDirection === 1 ? '↑' : '↓';
  mobileSortDirection.setAttribute('aria-label', `${sortDirection === 1 ? '오름차순' : '내림차순'} 정렬`);
  render();
}

mobileSort.addEventListener('change', () => setSort(mobileSort.value, defaultSortDirection(mobileSort.value)));
mobileSortDirection.addEventListener('click', () => setSort(sortKey, -sortDirection));
mobileLayout.addEventListener('change', (event) => {
  if (event.matches && sortKey === 'starLevel') setSort('name', 1);
});
document.querySelectorAll('th[data-sort]').forEach((header) => {
  header.querySelector('button').addEventListener('click', () => {
    const key = header.dataset.sort;
    setSort(key, sortKey === key ? -sortDirection : defaultSortDirection(key));
  });
});
loadCards();
