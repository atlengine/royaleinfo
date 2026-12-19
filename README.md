# Royaleinfo

Clash Royale 공식 API에서 특정 플레이어의 보유 카드를 수집하고 정렬·검색하는 로컬 대시보드입니다. Node.js 18 이상이 필요합니다.

## 시작하기

1. [Clash Royale Developer Portal](https://developer.clashroyale.com/)에서 API 키를 발급받습니다. 이 프로젝트는 공식 API를 [RoyaleAPI proxy](https://github.com/RoyaleAPI/cr-api-docs/blob/master/docs/proxy.md)로 요청하므로, API 키의 허용 IP에 `45.79.218.79`를 등록해야 합니다.
2. 프로젝트 루트의 `.env` 파일에 API 키를 입력합니다. 파일이 없다면 아래 내용으로 만드세요. `.env`는 Git에서 제외됩니다.

   ```dotenv
   CLASH_ROYALE_API_TOKEN=발급받은_API_키
   ```

3. 터미널에서 플레이어 태그로 수집합니다. 태그는 `#`을 포함해 따옴표로 감싸거나 `#` 없이 입력합니다.

   ```sh
   npm run update -- '#플레이어태그'
   npm run update -- '#다른플레이어태그'
   ```

   플레이어별로 명령을 실행하면 `cards.json`에 추가되며, 같은 태그를 다시 수집하면 해당 플레이어만 갱신됩니다. 기존 단일 플레이어 형식의 파일도 다음 수집 시 자동으로 변환됩니다. 요청이 실패하면 기존 파일은 유지됩니다. 또는 `CLASH_ROYALE_PLAYER_TAG` 환경 변수에 태그를 설정할 수 있습니다. `CLASH_ROYALE_API_TOKEN` 환경 변수가 설정되어 있으면 `.env`보다 우선합니다. API 키는 `cards.json`이나 브라우저로 전달되지 않습니다.
4. 화면을 실행합니다.

   ```sh
   npm start
   ```

   브라우저에서 <http://localhost:3000>을 열고 플레이어를 선택하세요. 데이터를 다시 수집한 뒤 페이지를 새로고침하면 최신 정보가 표시됩니다. 포트를 변경하려면 `PORT=3001 npm start`처럼 실행하세요.

### macOS에서 더블클릭으로 갱신

플레이어를 한 번 등록한 뒤에는 Finder에서 `update-cards.command`를 더블클릭하면 됩니다. `.env`의 API 키를 사용해 `cards.json`에 등록된 모든 플레이어를 차례로 갱신합니다. 완료 후 브라우저를 새로고침하세요. 터미널 창은 결과를 확인할 수 있도록 대기하며, Enter를 누르면 스크립트가 종료됩니다.

오류가 발생하면 처리를 중단하고 완료된 플레이어 수를 표시합니다. 앞서 갱신한 플레이어의 데이터는 유지됩니다. 실행 권한 오류가 나면 터미널에서 프로젝트 폴더로 이동한 뒤 `chmod +x update-cards.command`를 한 번 실행하세요.

### GitHub Actions에서 갱신

저장소의 **Settings → Secrets and variables → Actions**에서 `CLASH_ROYALE_API_TOKEN`이라는 이름의 Repository secret을 만들고 API 키를 저장하세요. GitHub의 **Actions → Update cards → Run workflow**에서 실행하면 `cards.json`에 등록된 모든 플레이어를 갱신하고 변경 사항을 현재 선택한 브랜치에 커밋합니다.

로컬과 GitHub Actions 모두 `proxy.royaleapi.dev`를 통해 요청합니다. 따라서 GitHub-hosted runner의 IP 대신 API 키의 허용 IP에 `45.79.218.79`가 등록되어 있어야 합니다. API 키는 RoyaleAPI proxy로 전달되므로 이 프록시를 신뢰하는 경우에만 사용하세요. 워크플로는 API 키를 로그에 출력하지 않습니다.

GitHub Pages에서 프로젝트 하위 경로(`/royaleinfo/`)로 배포해도 정적 파일과 `cards.json`을 불러오도록 리소스 경로는 상대 경로로 지정되어 있습니다.

플레이어 응답의 **보유 카드와 타워 카드**(`cards`, `supportCards`)를 표시합니다. 열 제목을 클릭하면 오름차순/내림차순으로 정렬할 수 있고 카드 이름·등급·최소 레벨로 동시에 필터링할 수 있습니다. 최소 레벨은 해당 레벨을 포함하며 게임 내 기준으로 판정합니다. 플레이어를 바꾸면 검색과 필터가 초기화됩니다. 레벨은 **게임 내 현재 레벨**로 표시하고 정렬합니다. API 레벨에 일반 +0, 희귀 +2, 영웅 +5, 전설 +8, 챔피언 +10을 적용합니다. 예를 들어 영웅 카드의 API 레벨 `5`는 화면에서 `10`으로 표시됩니다. `cards.json`의 API 원본 값은 변경하지 않습니다. API가 제공하지 않는 값이나 변환할 수 없는 등급의 레벨은 `—`로 표시하며, 최소 레벨 필터가 적용되면 레벨을 확인할 수 없는 카드는 제외합니다.

보유 수량은 **보유 장수 / 다음 레벨 강화에 필요한 장수 (충족률)**입니다. 충족률은 소수점 이하를 반올림한 정수로 표시하며 100%를 넘는 비율도 제한하지 않습니다. 분모는 보유 한도가 아니라 한 번 강화할 때 소비하는 카드 수량이며, [Supercell 공식 강화 요구량 표](https://supercell.com/en/games/clashroyale/blog/news/coming-in-the-next-update/)의 2025년 11월 개편 기준을 사용합니다. 카드가 충분하면 초록색으로 표시하며, 골드 충족 여부는 판정하지 않습니다. 최대 레벨 카드는 `MAX`, 요구량을 확인할 수 없는 레벨은 분모를 `—`로 표시합니다. 최대 레벨이거나 보유 수량·요구량을 확인할 수 없으면 충족률은 표시하지 않습니다. 보유 수량 정렬은 실제 보유 장수 기준입니다.

### 마스터리

수집 시 공식 API의 `badges`에서 카드별 `Mastery...` 배지를 찾아 카드의 `mastery` 필드에 레벨과 최대 레벨을 저장합니다. 내부 이름이 다른 카드의 매칭은 [RoyaleAPI 공개 카드 메타데이터](https://github.com/RoyaleAPI/cr-api-data/blob/master/docs/json/cards.json)를 참고하며, 수집 시 외부 메타데이터를 요청하지는 않습니다. 화면에서는 **레벨별 색상이 다른 7칸 블록**만 표시하며 레벨 7 이상은 전부 채워집니다. 마우스 툴팁과 접근성 레이블에는 원래 레벨을 제공합니다. 정렬도 원래 마스터리 레벨 기준입니다. 스타 레벨은 마스터리 뒤에 표시합니다.

기존 데이터는 플레이어별로 수집 명령을 다시 실행하세요. 배지가 없거나 기존 데이터에 마스터리가 없다면 `—`로 표시하며 0레벨로 추정하지 않습니다. 공식 API는 개별 마스터리 태스크의 진행 수치와 목표를 제공하지 않습니다. 태스크와 진화 레벨은 화면에서 표시하지 않습니다.

### 한글 카드명

영어 카드명 아래에 한글 이름을 함께 표시하며 두 언어 모두 검색할 수 있습니다. 정렬은 기존 영어 이름 기준을 유지합니다. 카드 ID별 한글 이름은 프로젝트 루트의 `card-names-ko.json`에서 관리합니다. [RoyaleAPI 공개 한국어 번역 데이터](https://github.com/RoyaleAPI/cr-api-data/blob/master/docs/json/cards_i18n.json)를 기본으로 최신 카드명을 보완했으며, 화면에서 외부 번역 서비스를 호출하지 않습니다. 새 카드의 이름이 없으면 `번역 미등록`으로 표시하므로 해당 파일에 이름을 추가하세요. 기존 `cards.json`을 다시 수집할 필요는 없습니다.

`cards.json`은 Git에 포함됩니다. 플레이어 정보가 공개 저장소에 올라갈 수 있으므로 공유할 때 주의하세요. `.env`가 이미 Git에 추적된 경우 `.gitignore`만으로는 보호되지 않으므로 추적 여부를 확인하세요. 이 프로젝트는 Supercell과 제휴하지 않았습니다.

## 테스트

```sh
npm test
```
