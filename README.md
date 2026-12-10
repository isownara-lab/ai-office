# AI 오피스 (Tauri 데스크톱 앱)

클로드 · 코덱스 · 피클 · 방글이가 함께 일하는 온라인 오피스입니다.
왼쪽에는 직원들이 걸어다니는 2D 오피스, 오른쪽에는 모든 대화가 보이는 전체 채팅창,
아래에는 일을 맡기는 입력창이 있습니다.

> 참고: EngChooN/ai-office 방식입니다. 사용자가 Claude 또는 GPT에 로그인해두면
> API 키 없이 동작하는 구조를 목표로 합니다. 1차 버전은 오피스 시뮬레이션 +
> 방글이 조율 구조이며, 실제 Claude Code / Codex 실행은 로그인된 사용자 PC에서만
> 가능합니다. 자세한 한계는 아래 “알려진 한계”를 참고하세요.

## 화면 구성

- **왼쪽 오피스 뷰 (Canvas)**: 책상, 회의실, 휴게실. 직원 캐릭터가 걸어다닙니다.
  일을 맡기면 자기 책상으로 걸어가 앉고, 다른 직원을 함께 언급하면 먼저 그 직원
  책상으로 걸어가 말풍선을 띄웁니다. 직원을 클릭하면 자기소개 말풍선이 뜹니다.
- **오른쪽 전체 채팅창**: 일 맡긴 내용, 직원의 답, 완료 보고, 승인 요청이 시간순으로
  모두 남습니다.
- **아래 입력창**: 직원을 고르거나 글 안에 “클로드야 …”처럼 이름을 적어 일을 맡깁니다.
  “중요한 일 (승인 필요)”에 체크하면 직원이 바로 끝내지 않고 승인 대기 상태가 됩니다.
  채팅창의 승인 카드에서 **승인** 또는 **반려**를 눌러주세요.
- **직원 관리**: 상단 “직원 관리” 버튼에서 직원을 추가·삭제하고, 역할을 직접 정할 수
  있습니다. 기본 역할은 “나중에 세팅”입니다. 기본 직원 4명: 클로드, 코덱스, 피클, 방글이.
- **일 목록**: 오피스 뷰 아래에서 맡긴 일과 상태를 볼 수 있습니다.
- **연결 상태**: 오른쪽 아래에서 이 PC에 `claude` / `codex` CLI가 설치돼 있는지 확인합니다.

## 데이터 저장

대화, 일 목록, 직원 설정은 이 PC 브라우저(localStorage)에 저장됩니다.
(`aioffice_employees_v1`, `aioffice_chat_v1`, `aioffice_tasks_v1`)

## Windows에서 빌드하는 방법

### 1. 준비물 설치 (처음 한 번만)

1. **Rust 설치**: https://rustup.rs/ 에서 `rustup-init.exe`를 내려받아 실행합니다.
   설치가 끝나면 새 터미널(명령 프롬프트 또는 PowerShell)을 여세요.
2. **Node.js 설치**: https://nodejs.org/ 에서 LTS(22 이상)를 설치합니다.
3. **Claude Code / Codex 로그인 (실제 AI 작업을 쓸 때만 필요)**:
   - Claude Code를 설치하고 `claude` 명령으로 로그인합니다.
   - Codex를 설치하고 로그인합니다.
   - 로그인하지 않으면 오피스 화면·채팅·승인 흐름은 그대로 쓸 수 있지만,
     Rust 쪽 `run_agent_task`는 “CLI를 실행할 수 없습니다”라는 에러를 돌려줍니다.
4. **비밀번호 주의**: 비밀번호는 절대 이 앱이나 채팅창에 입력하지 마세요.
   각 AI 서비스에 직접 로그인하세요.

### 2. 프로젝트 내려받기

```powershell
git clone <이 프로젝트 저장소 주소>
cd ai-office-app
```

### 3. 의존성 설치

```powershell
npm install
```

### 4. 개발 모드로 실행

```powershell
npm run dev
```

### 5. 설치 파일(.exe / .msi) 만들기

```powershell
npm run build
```

완료되면 아래 폴더에 설치 파일이 생깁니다.

- `src-tauri\target\release\bundle\nsis\*.exe`
- `src-tauri\target\release\bundle\msi\*.msi`

그 파일을 실행하면 AI 오피스가 설치됩니다.

### GitHub Actions로 Windows 설치 파일 만들기 (내 PC에서 빌드하기 싫을 때)

1. 이 폴더(`ai-office-app`)를 GitHub 저장소의 루트로 올립니다.
2. GitHub 저장소의 **Actions** 탭에서 **Build Windows** 워크플로를 실행합니다.
3. 완료되면 **Artifacts**에서 `windows-installer`를 내려받습니다.

## Rust 쪽 명령 (src-tauri/src/lib.rs)

- `get_app_info`: 앱 이름·버전
- `list_employees`: 기본 직원 4명 목록
- `record_task`: 일 맡기기 기록 (실제 저장은 프론트엔드 localStorage)
- `check_agent_cli`: `claude` / `codex` CLI 설치 여부 확인 (`where` 명령 사용)
- `run_agent_task`: Claude Code(`-p` 모드) 또는 Codex(`exec` 모드) 1회 실행.
  셸을 거치지 않고 허용된 바이너리만 실행합니다. 프론트엔드는 이 명령을
  자동으로 호출하지 않습니다. 로그인 세션이 없는 PC에서는 실패합니다.

## 알려진 한계 (솔직히 적습니다)

- **Windows .exe 빌드를 이 리눅스 VM에서 직접 검증하지 못했습니다.**
  Rust는 설치돼 있지만(`/home/hatch/.cargo/bin`, rustc 1.100.1),
  `/tmp`가 512MB밖에 안 돼 Tauri CLI 전체 컴파일이 실패했고,
  Windows용 빌드에는 Windows 도구·WebView2가 필요합니다.
  Windows PC 또는 GitHub Actions에서 빌드해 확인해야 합니다.
- **실제 Claude / Codex 로그인 연동을 검증하지 못했습니다.**
  이 VM에는 Claude·Codex 로그인 세션이 없습니다. `run_agent_task`와
  `check_agent_cli`는 코드로만 준비돼 있고, 로그인된 Windows PC에서
  직접 확인해야 합니다.
- **외부 AI가 오피스 안에서 실시간으로 서로 대화하지는 않습니다.**
  1차 버전은 직원 캐릭터 이동·말풍선·채팅·승인 흐름을 화면으로 보여주는
  시뮬레이션 + 방글이 조율 구조입니다. 외부 AI 결과는 사용자가 가져오거나,
  로그인된 PC에서 CLI로 실행해 가져오는 방식입니다.
- **프론트엔드 미리보기는 브라우저에서만 확인했습니다.**
  Tauri 창 안에서의 동작은 Windows 빌드 후 확인해야 합니다.
