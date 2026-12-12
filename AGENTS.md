# AGENTS.md — mood-log (Zero-Build Public Spoke)

이 저장소는 P-IDAS 생태계의 독립 Zero-Build 마이크로앱(`mood-log`)이다. Public 저장소 + GitHub Pages로 배포되므로 코드·문서에 개인정보나 개인 볼트 정보를 절대 넣지 않으며, 모든 기록과 개인 설정은 기기 브라우저(`localStorage`)에만 보관한다.

## Non-Negotiable Rules

1. **Zero-Build & `file://` 즉시 실행**
   - 번들러, 프레임워크, 외부 CDN 스크립트 없이 순수 `index.html`, `styles.css`, `app.js`로 유지한다.
   - `<script type="module">` 대신 일반 `<script defer>`를 사용해 로컬 `file://`에서도 CORS 오류 없이 실행되도록 한다.
   - Service Worker는 `http(s)` 환경에서만 등록하며, 모든 에셋 경로는 상대 경로(`./`)를 사용해 GitHub Pages 하위 경로(`/mood-log/`)에서도 정상 동작하게 유지한다.

2. **Public 저장소 프라이버시 & 배포 위생**
   - `<meta name="robots" content="noindex, nofollow">`와 `robots.txt`를 유지한다.
   - 실명, 연락처, 주소, 금융 정보, 개인 볼트 절대 경로, 개인 위키링크를 코드나 문서에 하드코딩하지 않는다. 볼트·미러 경로 표기는 `<DataRoot>`, `<FilesRoot>`만 사용한다.
   - 개인 위키링크(`projectLink`)와 감정 칩 커스텀 목록은 코드가 아니라 앱 내 설정(`localStorage`)에만 저장한다.
   - `.gitignore`의 `**/raw/` 규칙을 유지한다.

3. **스토리지 네임스페이스 격리**
   - 모든 앱 상태(글 목록, 임시 초안, 설정, 테마)는 단일 키 `pidas_micro_mood-log_v1` 아래에만 저장한다.
   - 초기화 시 `localStorage.clear()`를 절대 호출하지 않고 `APP_CONFIG.storageKey`만 제거한다.

4. **P-IDAS Inbox 환류 계약 (`To-PIDAS` → `<DataRoot>/Inbox/`)**
   - 내보내기 파일명은 `YYYY-MM-DD_mood-log.md` 형식을 따른다.
   - `<DataRoot>/Inbox/` 수집 시 `DUPLICATE_ITEM_ID` 충돌을 막기 위해 **YAML frontmatter(`---`) 없이 순수 마크다운 본문만 출력**한다.
   - 앱 내 설정에 `projectLink`가 입력되어 있으면 본문 첫 줄에 자동 삽입한다.
   - 각 기록은 `syncedAt`으로 환류 여부를 추적하며, 전달은 `navigator.share` 우선 + `.md` 다운로드 및 클립보드 복사 폴백을 제공한다.

5. **Spoke v1 JSON 백업 계약**
   - JSON 백업은 `{ source: "mood-log", schemaVersion: 1, exportedAt, settings, records: { entries } }` 봉투 구조를 유지해 환경설정과 순수 기록 데이터를 분리한다.
   - 복원 로직은 구형 백업(`entries` 최상위 배열)과의 하위 호환을 유지한다.
