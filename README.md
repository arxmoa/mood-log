# Mood Log

생각날 때 바로 열어 감정적인 글을 편하게 쏟아내는 **P-IDAS Zero-Build Spoke** 마이크로앱입니다.  
서버 전송 없이 기기 브라우저(`localStorage`)에만 저장되며, 미전송 추적, Spoke v1 JSON 백업·복원, 그리고 `<FilesRoot>\To-PIDAS\` → `<DataRoot>\Inbox\` 순수 마크다운 단방향 환류를 지원합니다.

## 주요 기능

- **Zero-Build & 오프라인 PWA:** GitHub Pages 배포 후 상단 **`설치`** 버튼으로 홈 화면에 추가할 수 있으며, 새 버전 배포 시 **`업데이트`** 버튼으로 즉시 반영됩니다.
- **무마찰 글쓰기 + 원탭 구조 템플릿:** 평소에는 자유롭게 바로 적고, 필요할 때 입력창 상단의 **`+ 자기평가 보정`**(`사실 / 내 해석 / 다음 대응`)·**`+ 의사결정 로그`**(`선택 / 핵심 가정 / 4주 뒤 검증 예정일`) 버튼으로 즉시 구조화할 수 있습니다(`Ctrl/Cmd + Enter` 저장).
- **미전송 추적 (`syncedAt`) & 범위 선택:** 기기에 이전 글을 남겨둔 상태에서도 **`미전송`** 범위만 골라 내보내고 **`전송 완료 표시`**로 중복 환류를 방지할 수 있습니다.
- **앱 내 개인 설정 (기기 전용 저장):** Public 저장소 코드에 개인 정보를 적지 않고, 앱 안 **설정**에서 `projectLink` 위키링크와 감정 칩 목록을 직접 편집합니다.
- **Spoke v1 JSON 백업 · 복원:** `{ source, schemaVersion, exportedAt, settings, records }` 표준 봉투로 백업하고 중복 없이 병합 복원합니다(구형 백업 형식 호환).

## P-IDAS 환류 흐름 (`To-PIDAS` 경유)

1. **`공유`** 버튼으로 `YYYY-MM-DD_mood-log.md`(YAML frontmatter 없는 순수 마크다운)를 Google Drive **`To-PIDAS`** 폴더에 저장합니다.
2. 직후 **`전송 완료 표시`**를 눌러 방금 보낸 글을 환류 완료 상태로 마킹합니다.
3. PC에서 `pc-ops`의 `scripts/ingest-mobile-inbox.ps1`(또는 수동 이동)이 `<FilesRoot>\To-PIDAS\`에서 `<DataRoot>\Inbox\`로 안전하게 이동합니다.
4. 데스크톱 P-IDAS **수집함(Inbox)**에서 정리합니다.

## GitHub Pages 활성화 (최초 1회)

1. 저장소 **Settings → Pages**로 이동합니다.
2. **Source**를 `Deploy from a branch`, **Branch**를 `main` / `/(root)`로 선택하고 **Save**를 누릅니다.
3. 발급된 URL을 폰 브라우저에서 열고 상단 **`설치`** 버튼으로 홈 화면에 추가합니다.
