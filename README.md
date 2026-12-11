# Mood Log

생각날 때 바로 열어 감정적인 글을 편하게 쏟아내는 Zero-Build 마이크로앱입니다.  
서버 전송 없이 기기 브라우저(`localStorage`)에만 저장되며, 앱 안에서 개인 설정과 JSON 백업·복원, P-IDAS `<DataRoot>/Inbox/`용 순수 마크다운 환류를 모두 처리할 수 있습니다.

## 주요 기능

- **Zero-Build & 오프라인 PWA:** GitHub Pages 배포 후 폰 홈 화면에 추가하면 오프라인에서도 독립 앱처럼 동작합니다.
- **무마찰 글쓰기:** 제목·감정 선택 모두 선택 사항이며, 입력 중인 글은 자동 임시 저장됩니다. (`Ctrl/Cmd + Enter` 저장)
- **앱 내 개인 설정 (기기 전용 저장):** Public 저장소 코드에 개인 정보를 적지 않고, 앱 안 **설정**에서 `projectLink` 위키링크와 감정 칩 목록을 직접 편집할 수 있습니다.
- **JSON 전체 백업 · 복원:** 브라우저 데이터 삭제에 대비해 전체 기록과 설정을 JSON 파일로 백업하고, 중복 없이 병합 복원할 수 있습니다.
- **P-IDAS 환류 규격:** YAML frontmatter 없는 순수 마크다운(`YYYY-MM-DD_mood-log.md`)을 **공유**(`navigator.share`) / **.md 저장** / **복사**로 내보냅니다.

## GitHub Pages 활성화 (최초 1회)

1. 저장소 **Settings → Pages**로 이동합니다.
2. **Source**를 `Deploy from a branch`, **Branch**를 `main` / `/(root)`로 선택하고 **Save**를 누릅니다.
3. 발급된 URL을 폰 브라우저에서 열고 **홈 화면에 추가**합니다.
