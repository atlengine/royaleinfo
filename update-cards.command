#!/bin/bash

cd -- "$(dirname -- "$0")" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"

if ! command -v node >/dev/null 2>&1; then
  printf 'Node.js를 찾을 수 없습니다. Node.js 18 이상을 설치한 뒤 다시 실행하세요.\n'
  read -r -p "Enter 키를 누르면 창을 닫을 수 있습니다."
  exit 1
fi

node <<'NODE'
const { readPlayers, readToken, updateCards } = require('./update-cards');

let updated = 0;

async function main() {
  const players = await readPlayers('cards.json');
  if (!players.length) {
    throw new Error('등록된 플레이어가 없습니다. 먼저 README의 수집 명령으로 플레이어를 추가하세요.');
  }
  const token = await readToken();
  console.log(`등록된 플레이어 ${players.length}명의 카드 데이터를 갱신합니다.\n`);
  for (const entry of players) {
    console.log(`${entry.player.name} (${entry.player.tag}) 갱신 중...`);
    const data = await updateCards(entry.player.tag, token);
    updated++;
    console.log(`카드 ${data.cards.length}개 저장 완료\n`);
  }
  console.log('모든 플레이어 갱신 완료! 브라우저를 새로고침해 주세요.');
}

main().catch((error) => {
  console.error(`업데이트 중단 (${updated}명 완료): ${error.message}`);
  process.exitCode = 1;
});
NODE

status=$?
printf '\n'
read -r -p "Enter 키를 누르면 창을 닫을 수 있습니다."
exit "$status"
