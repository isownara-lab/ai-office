# AI 오피스 통합 설치팩 (Windows)
# 사용법: 이 파일을 오른쪽 클릭 > PowerShell로 실행 (관리자 권한 권장)
# 하는 일: Rust, Node.js LTS, Git, Claude Code, Codex 설치 확인/설치 -> 프로젝트 빌드 -> 설치 파일 실행
# 비밀번호는 절대 묻지 않습니다. Claude / Codex 로그인은 설치 후 당신이 직접 합니다.

$ErrorActionPreference = "Stop"

Write-Host "=== AI 오피스 통합 설치 시작 ===" -ForegroundColor Cyan

function Test-Command($name) { return [bool](Get-Command $name -ErrorAction SilentlyContinue) }

function Install-Winget($id, $name) {
  if (winget list --id $id -e 2>$null | Select-String $id) {
    Write-Host "$name 이미 설치됨" -ForegroundColor Green
  } else {
    Write-Host "$name 설치 중..." -ForegroundColor Yellow
    winget install --id $id -e --accept-source-agreements --accept-package-agreements
  }
}

if (-not (Test-Command winget)) {
  Write-Host "winget이 없습니다. Microsoft Store에서 '앱 설치 관리자'를 먼저 설치해주세요." -ForegroundColor Red
  exit 1
}

# 1. 필수 도구 설치
Install-Winget "Rustlang.Rustup" "Rust (rustup)"
Install-Winget "OpenJS.NodeJS.LTS" "Node.js LTS"
Install-Winget "Git.Git" "Git"
Install-Winget "Anthropic.ClaudeCode" "Claude Code"
Install-Winget "OpenAI.Codex" "Codex"

# PATH 새로고침
$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")

# 2. Rust / Node 확인
rustc --version
node --version
npm --version

# 3. 프로젝트 빌드 (이 스크립트와 같은 폴더에 프로젝트가 있다고 가정)
$ProjectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ProjectDir
Write-Host "프로젝트 폴더: $ProjectDir" -ForegroundColor Cyan

$env:TMPDIR = "$env:TEMP"
npm install
npm run build

# 4. 설치 파일 찾기
$msi = Get-ChildItem -Path "src-tauri\target\release\bundle\msi\*.msi" -ErrorAction SilentlyContinue | Select-Object -First 1
$exe = Get-ChildItem -Path "src-tauri\target\release\bundle\nsis\*.exe" -ErrorAction SilentlyContinue | Select-Object -First 1

if ($msi) {
  Write-Host "설치 파일: $($msi.FullName)" -ForegroundColor Green
  Start-Process $msi.FullName
} elseif ($exe) {
  Write-Host "설치 파일: $($exe.FullName)" -ForegroundColor Green
  Start-Process $exe.FullName
} else {
  Write-Host "빌드는 됐는데 설치 파일을 찾지 못했습니다. src-tauri\target\release\bundle 폴더를 확인해주세요." -ForegroundColor Yellow
}

Write-Host "=== 통합 설치 완료 ===" -ForegroundColor Cyan
Write-Host "다음은 당신이 직접 합니다: Claude Code / Codex 로그인, AI 오피스에서 직원 역할 세팅" -ForegroundColor Yellow
