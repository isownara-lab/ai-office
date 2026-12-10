// AI 오피스 — Tauri Rust 백엔드
// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
//
// 중요: Claude Code / Codex CLI 실행은 실제 로그인 세션이 있는 사용자 PC에서만
// 동작합니다. 이 코드는 사용자의 비밀번호를 절대 수집·저장하지 않으며,
// 외부 AI 계정에 자동으로 로그인하지도 않습니다.
// - `claude` 명령은 Claude Code가 설치돼 있고 `claude`로 로그인돼 있을 때만 됩니다.
// - `codex` 명령은 Codex가 설치돼 있고 로그인돼 있을 때만 됩니다.
// - 여기 리눅스 VM에는 그 로그인 세션이 없으므로, 이 파일은 빌드만 준비하고
//   Windows에서 사용자가 직접 실행할 때 동작합니다.
// - `run_agent_task`는 셸을 거치지 않고, 허용된 바이너리 이름만 고정 인자로
//   실행합니다. 임의 명령 실행은 하지 않습니다.

use serde::Serialize;
use std::process::Command;

#[derive(Serialize)]
pub struct AppInfo {
    name: String,
    version: String,
    note: String,
}

#[derive(Serialize)]
pub struct AgentCliStatus {
    agent: String,
    found: bool,
    path: Option<String>,
}

#[derive(Serialize)]
pub struct TaskRecord {
    employee: String,
    text: String,
    needs_approval: bool,
    recorded_at: String,
}

#[tauri::command]
fn get_app_info() -> AppInfo {
    AppInfo {
        name: "AI 오피스".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        note: "Claude Code / Codex 실행은 로그인된 사용자 PC에서만 가능합니다.".to_string(),
    }
}

/// 프론트엔드 기본 직원 목록과 같은 목록을 Rust 쪽에서도 돌려줍니다.
/// 역할은 사용자가 나중에 직접 정하므로 기본값은 "나중에 세팅"입니다.
#[tauri::command]
fn list_employees() -> Vec<serde_json::Value> {
    serde_json::json!([
        { "id": "claude", "name": "클로드", "service": "Claude", "color": "#d97706", "role": "나중에 세팅" },
        { "id": "codex", "name": "코덱스", "service": "Codex", "color": "#2563eb", "role": "나중에 세팅" },
        { "id": "pickle", "name": "피클", "service": "기타 AI", "color": "#16a34a", "role": "나중에 세팅" },
        { "id": "banggeul", "name": "방글이", "service": "Muse", "color": "#7c3aed", "role": "나중에 세팅" }
    ])
    .as_array()
    .cloned()
    .unwrap_or_default()
}

/// 일 맡기기를 Rust 쪽에 기록으로 남깁니다.
/// 실제 저장(채팅·일 목록)은 프론트엔드 localStorage가 담당합니다.
#[tauri::command]
fn record_task(employee: String, text: String, needs_approval: bool) -> TaskRecord {
    TaskRecord {
        employee,
        text,
        needs_approval,
        recorded_at: chrono_like_now(),
    }
}

fn chrono_like_now() -> String {
    // chrono 의존성을 추가하지 않고, 시스템 시간을 초 단위로 돌려줍니다.
    // 프론트엔드에서 표시용 시간으로 쓰지 않고, 기록 식별용으로만 씁니다.
    match std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH) {
        Ok(d) => format!("{}", d.as_secs()),
        Err(_) => "0".to_string(),
    }
}

/// 허용된 에이전트 CLI가 이 PC에 설치돼 있는지 확인합니다.
/// Windows에서는 `where`, 그 외에서는 `which`를 씁니다. 셸을 거치지 않습니다.
#[tauri::command]
fn check_agent_cli(agent: String) -> AgentCliStatus {
    let binary = match agent.as_str() {
        "claude" => "claude",
        "codex" => "codex",
        _ => {
            return AgentCliStatus {
                agent,
                found: false,
                path: None,
            };
        }
    };
    let lookup = if cfg!(target_os = "windows") {
        "where"
    } else {
        "which"
    };
    let output = Command::new(lookup).arg(binary).output();
    match output {
        Ok(out) if out.status.success() => {
            let path = String::from_utf8_lossy(&out.stdout)
                .lines()
                .next()
                .unwrap_or("")
                .trim()
                .to_string();
            AgentCliStatus {
                agent: agent.to_string(),
                found: !path.is_empty(),
                path: if path.is_empty() { None } else { Some(path) },
            }
        }
        _ => AgentCliStatus {
            agent: agent.to_string(),
            found: false,
            path: None,
        },
    }
}

/// 외부 AI CLI를 1회 실행합니다. (사용자 PC 전용, 로그인 세션 필요)
/// - agent는 "claude" 또는 "codex"만 허용합니다.
/// - 셸을 거치지 않고 바이너리를 직접 실행합니다.
/// - Claude Code는 비대화형 `-p` 모드, Codex는 `exec` 모드로 실행합니다.
/// - CLI가 없거나 로그인돼 있지 않으면 에러 문자열을 돌려주고, 앱은 멈추지 않습니다.
/// - 프론트엔드는 이 명령을 자동으로 호출하지 않습니다. 사용자가 "실행"을
///   명시적으로 선택했을 때만 호출하도록 연결하세요.
#[tauri::command]
fn run_agent_task(agent: String, prompt: String) -> Result<String, String> {
    if prompt.trim().is_empty() {
        return Err("프롬프트가 비어 있습니다.".to_string());
    }
    if prompt.chars().count() > 4000 {
        return Err("프롬프트가 너무 깁니다. 4000자 이내로 줄여주세요.".to_string());
    }
    let (binary, args): (&str, Vec<&str>) = match agent.as_str() {
        "claude" => ("claude", vec!["-p", prompt.as_str()]),
        "codex" => ("codex", vec!["exec", prompt.as_str()]),
        _ => {
            return Err(
                "지원하지 않는 에이전트입니다. claude 또는 codex만 가능합니다.".to_string(),
            );
        }
    };
    let output = Command::new(binary).args(&args).output().map_err(|e| {
        format!(
            "{} CLI를 실행할 수 없습니다. 설치와 로그인을 확인하세요: {}",
            binary, e
        )
    })?;
    if output.status.success() {
        Ok(String::from_utf8_lossy(&output.stdout).to_string())
    } else {
        Err(format!(
            "{} 실행 실패: {}",
            binary,
            String::from_utf8_lossy(&output.stderr)
        ))
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            get_app_info,
            list_employees,
            record_task,
            check_agent_cli,
            run_agent_task
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
