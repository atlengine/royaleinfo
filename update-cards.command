#!/bin/bash

cd -- "$(dirname -- "$0")" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"

if ! command -v node >/dev/null 2>&1; then
  printf 'Node.js를 찾을 수 없습니다. Node.js 18 이상을 설치한 뒤 다시 실행하세요.\n'
  read -n 1 -s -r -p "아무 키나 누르면 창을 닫습니다."
    exit 1
fi

node scripts/update-cards.js -local
status=$?
printf '\n'
# read -n 1 -s -r -p "아무 키나 누르면 창을 닫습니다."
exit "$status"
