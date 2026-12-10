// AI 오피스 — 프론트엔드 (Vanilla JS + Canvas)
// 데이터는 localStorage에 저장합니다. Tauri가 있으면 Rust 명령을 보조로 씁니다.
// 실제 Claude Code / Codex 실행은 사용자 PC에 로그인된 세션에서만 가능합니다.
// 이 파일은 외부 AI를 자동으로 실행하지 않습니다.

const LS_EMPLOYEES = "aioffice_employees_v1";
const LS_CHAT = "aioffice_chat_v1";
const LS_TASKS = "aioffice_tasks_v1";

const DEFAULT_EMPLOYEES = [
  { id: "claude", name: "클로드", service: "Claude", color: "#d97706", role: "나중에 세팅" },
  { id: "codex", name: "코덱스", service: "Codex", color: "#2563eb", role: "나중에 세팅" },
  { id: "pickle", name: "피클", service: "기타 AI", color: "#16a34a", role: "나중에 세팅" },
  { id: "banggeul", name: "방글이", service: "Muse", color: "#7c3aed", role: "나중에 세팅" },
];

// 책상 위치 (Canvas 논리 좌표 920x560)
const DESKS = [
  { x: 150, y: 150 },
  { x: 430, y: 150 },
  { x: 150, y: 380 },
  { x: 430, y: 380 },
];

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장 실패 무시 */ }
}

let employees = load(LS_EMPLOYEES, null);
if (!Array.isArray(employees) || employees.length === 0) {
  employees = structuredClone(DEFAULT_EMPLOYEES);
  save(LS_EMPLOYEES, employees);
}
let chat = load(LS_CHAT, []);
let tasks = load(LS_TASKS, []);

// 직원별 화면 상태 (저장 대상 아님)
const actors = new Map();
function actorFor(emp, index) {
  if (!actors.has(emp.id)) {
    const desk = DESKS[index % DESKS.length];
    actors.set(emp.id, {
      x: desk.x + 140, y: desk.y + 40,
      tx: desk.x + 140, ty: desk.y + 40,
      desk, status: "대기 중", bubble: "", bubbleUntil: 0,
      wanderAt: Date.now() + 2000 + Math.random() * 4000,
    });
  }
  return actors.get(emp.id);
}
employees.forEach((e, i) => actorFor(e, i));

function nowTime() {
  return new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
}
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ---------- Tauri 보조 호출 (없으면 브라우저 미리보기로 동작) ----------
async function tauriInvoke(cmd, args) {
  if (!window.__TAURI__?.core?.invoke) return null;
  try { return await window.__TAURI__.core.invoke(cmd, args); }
  catch (e) { console.warn("Tauri 명령 실패:", cmd, e); return null; }
}

// ---------- 채팅 ----------
const chatLogEl = document.getElementById("chat-log");
function renderChat() {
  chatLogEl.innerHTML = "";
  for (const m of chat) {
    const div = document.createElement("div");
    div.className = `chat-msg ${m.kind || ""}`;
    const who = document.createElement("span");
    who.className = "who";
    who.textContent = m.who;
    const time = document.createElement("span");
    time.className = "time";
    time.textContent = m.time || "";
    who.appendChild(time);
    div.appendChild(who);
    const body = document.createElement("div");
    body.textContent = m.text;
    div.appendChild(body);
    if (m.kind === "approval" && m.taskId) {
      const row = document.createElement("div");
      row.className = "approval-btns";
      const ok = document.createElement("button");
      ok.type = "button"; ok.className = "approve"; ok.textContent = "승인";
      ok.onclick = () => decideTask(m.taskId, true);
      const no = document.createElement("button");
      no.type = "button"; no.className = "reject"; no.textContent = "반려";
      no.onclick = () => decideTask(m.taskId, false);
      row.appendChild(ok); row.appendChild(no);
      div.appendChild(row);
    }
    chatLogEl.appendChild(div);
  }
  chatLogEl.scrollTop = chatLogEl.scrollHeight;
}
function addChat(who, text, kind = "") {
  chat.push({ who, text, kind, time: nowTime() });
  save(LS_CHAT, chat);
  renderChat();
}

// ---------- 일 목록 ----------
const tasksUl = document.getElementById("tasks-ul");
function statusLabel(s) {
  return { "대기 중": "idle", "이동 중": "working", "일하는 중": "working", "승인 대기": "waiting", "완료": "done", "반려됨": "idle" }[s] || "idle";
}
function renderTasks() {
  tasksUl.innerHTML = "";
  if (tasks.length === 0) {
    const li = document.createElement("li");
    li.textContent = "아직 맡긴 일이 없습니다. 아래에서 일을 맡겨보세요.";
    tasksUl.appendChild(li);
    return;
  }
  for (const t of [...tasks].reverse().slice(0, 10)) {
    const li = document.createElement("li");
    const left = document.createElement("span");
    left.textContent = `${t.employeeName} · ${t.text}`;
    const right = document.createElement("span");
    right.className = `status ${statusLabel(t.status)}`;
    right.textContent = t.status + (t.important ? " · 중요" : "");
    li.appendChild(left); li.appendChild(right);
    tasksUl.appendChild(li);
  }
  const working = employees.filter((e) => {
    const a = actors.get(e.id);
    return a && (a.status === "일하는 중" || a.status === "이동 중");
  }).length;
  document.getElementById("working-count").textContent = `일하는 중 ${working}명`;
}

// ---------- 직원 선택 / 관리 ----------
const assigneeSelect = document.getElementById("assignee-select");
function renderAssigneeSelect() {
  assigneeSelect.innerHTML = "";
  const all = document.createElement("option");
  all.value = ""; all.textContent = "직원 자동 선택 (이름으로 지목)";
  assigneeSelect.appendChild(all);
  for (const e of employees) {
    const o = document.createElement("option");
    o.value = e.id;
    o.textContent = `${e.name} (${e.service} · ${e.role || "나중에 세팅"})`;
    assigneeSelect.appendChild(o);
  }
}

const employeeListEl = document.getElementById("employee-list");
function renderEmployeeList() {
  employeeListEl.innerHTML = "";
  employees.forEach((e) => {
    const li = document.createElement("li");
    const dot = document.createElement("span");
    dot.className = "dot"; dot.style.background = e.color;
    const name = document.createElement("strong");
    name.textContent = e.name;
    const svc = document.createElement("span");
    svc.className = "muted"; svc.textContent = e.service;
    const role = document.createElement("input");
    role.type = "text"; role.value = e.role || ""; role.placeholder = "역할 (나중에 세팅)";
    role.setAttribute("aria-label", `${e.name} 역할`);
    role.onchange = () => {
      e.role = role.value.trim() || "나중에 세팅";
      save(LS_EMPLOYEES, employees);
      renderAssigneeSelect();
      addChat("시스템", `${e.name}의 역할이 “${e.role}”(으)로 저장됐습니다.`, "system");
    };
    const del = document.createElement("button");
    del.type = "button"; del.textContent = "삭제";
    del.onclick = () => {
      if (!confirm(`${e.name} 직원을 삭제할까요? 맡긴 일 기록은 남습니다.`)) return;
      employees = employees.filter((x) => x.id !== e.id);
      actors.delete(e.id);
      save(LS_EMPLOYEES, employees);
      renderAll();
      addChat("시스템", `${e.name} 직원이 삭제됐습니다.`, "system");
    };
    li.append(dot, name, svc, role, del);
    employeeListEl.appendChild(li);
  });
}

function renderAll() {
  renderChat();
  renderTasks();
  renderAssigneeSelect();
  renderEmployeeList();
}

// ---------- 일 맡기기 ----------
function findEmployeeByName(text) {
  return employees.find((e) => text.includes(e.name)) || null;
}

function assignTask(text, important, forcedId) {
  const mentioned = findEmployeeByName(text);
  const emp = (forcedId && employees.find((e) => e.id === forcedId))
    || mentioned
    || employees.find((e) => e.name === "방글이")
    || employees[0];
  if (!emp) return;
  const other = mentioned && mentioned.id !== emp.id ? mentioned : null;
  // 두 명 언급: 예) "클로드야 코덱스한테 전달해줘" → 맡은 직원이 먼저 상대 책상으로 감
  const collaborator = other || employees.find((e) => e.id !== emp.id && text.includes(e.name)) || null;

  const task = {
    id: uid(), employeeId: emp.id, employeeName: emp.name,
    text, important: !!important, status: "이동 중", createdAt: new Date().toISOString(),
  };
  tasks.push(task);
  save(LS_TASKS, tasks);

  addChat("나", text, "user");
  addChat(emp.name, `“${text}” 받았어요. ${collaborator ? `${collaborator.name}한테 먼저 들렀다가 ` : ""}제 책상으로 가서 일할게요.`, "");
  tauriInvoke("record_task", { employee: emp.name, text, needsApproval: !!important });

  const actor = actorFor(emp, employees.indexOf(emp));
  actor.status = "이동 중";
  actor.bubble = "일 받았어요!";
  actor.bubbleUntil = Date.now() + 2500;

  // 이동 경로: 협업 상대 책상 → 자기 책상
  const queue = [];
  if (collaborator) {
    const ca = actorFor(collaborator, employees.indexOf(collaborator));
    queue.push({ x: ca.desk.x + 140, y: ca.desk.y + 40, stop: `${collaborator.name}에게 전달 중…` });
  }
  queue.push({ x: actor.desk.x + 40, y: actor.desk.y + 40, stop: "일하는 중" });
  actor.queue = queue;
  actor.taskId = task.id;
  actor.important = !!important;
  renderTasks();
}

function decideTask(taskId, approved) {
  const task = tasks.find((t) => t.id === taskId);
  if (!task) return;
  const emp = employees.find((e) => e.id === task.employeeId);
  const actor = emp ? actors.get(emp.id) : null;
  if (approved) {
    task.status = "완료";
    addChat(emp ? emp.name : "직원", `승인 감사합니다. “${task.text}” 완료 보고합니다.`, "report");
    if (actor) { actor.status = "대기 중"; actor.bubble = "완료했어요!"; actor.bubbleUntil = Date.now() + 3000; }
  } else {
    task.status = "반려됨";
    addChat(emp ? emp.name : "직원", `“${task.text}” 반려됐습니다. 다시 알려주시면 고칠게요.`, "");
    if (actor) { actor.status = "대기 중"; actor.bubble = "반려됐어요."; actor.bubbleUntil = Date.now() + 2500; }
  }
  save(LS_TASKS, tasks);
  renderTasks();
}

function finishTask(actor, taskId) {
  const task = tasks.find((t) => t.id === taskId);
  if (!task) { actor.status = "대기 중"; return; }
  if (task.important && task.status !== "완료") {
    task.status = "승인 대기";
    actor.status = "승인 대기";
    actor.bubble = "승인 대기 중";
    actor.bubbleUntil = Date.now() + 6000;
    save(LS_TASKS, tasks);
    // 승인 카드 메시지를 추가 (승인/반려 버튼 포함)
    chat.push({ who: "승인 요청", text: `“${task.text}” — 담당: ${task.employeeName}. 준비됐어요. 승인하면 완료 보고합니다.`, kind: "approval", taskId: task.id, time: nowTime() });
    save(LS_CHAT, chat);
    renderChat();
    renderTasks();
    return;
  }
  task.status = "완료";
  save(LS_TASKS, tasks);
  addChat(task.employeeName, `“${task.text}” 완료했어요. 보고합니다.`, "report");
  actor.status = "대기 중";
  actor.bubble = "완료했어요!";
  actor.bubbleUntil = Date.now() + 3000;
  renderTasks();
}

// ---------- Canvas 오피스 뷰 ----------
const canvas = document.getElementById("office-canvas");
const ctx = canvas.getContext("2d");
const W = 920, H = 560;

function drawOffice() {
  ctx.clearRect(0, 0, W, H);
  // 바닥
  ctx.fillStyle = "#f1f5f9"; ctx.fillRect(0, 0, W, H);
  // 회의실 (오른쪽 위)
  ctx.fillStyle = "#dbeafe"; ctx.fillRect(660, 20, 240, 180);
  ctx.strokeStyle = "#93c5fd"; ctx.strokeRect(660, 20, 240, 180);
  ctx.fillStyle = "#1e40af"; ctx.font = "bold 15px sans-serif"; ctx.fillText("회의실", 680, 48);
  ctx.fillStyle = "#bfdbfe"; ctx.beginPath(); ctx.ellipse(780, 120, 90, 38, 0, 0, Math.PI * 2); ctx.fill();
  // 휴게실 (오른쪽 아래)
  ctx.fillStyle = "#dcfce7"; ctx.fillRect(660, 340, 240, 200);
  ctx.strokeStyle = "#86efac"; ctx.strokeRect(660, 340, 240, 200);
  ctx.fillStyle = "#166534"; ctx.fillText("휴게실 ☕", 680, 368);
  ctx.fillStyle = "#bbf7d0"; ctx.fillRect(700, 400, 60, 40); ctx.fillRect(800, 400, 60, 40);
  // 복도
  ctx.fillStyle = "#e2e8f0"; ctx.fillRect(600, 20, 40, 520);

  // 책상
  employees.forEach((e, i) => {
    const d = DESKS[i % DESKS.length];
    const a = actorFor(e, i);
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#94a3b8";
    ctx.fillRect(d.x, d.y, 110, 64); ctx.strokeRect(d.x, d.y, 110, 64);
    ctx.fillStyle = "#64748b"; ctx.font = "12px sans-serif";
    ctx.fillText(`${e.name} 책상`, d.x + 6, d.y + 18);
    ctx.fillStyle = e.color; ctx.fillRect(d.x + 10, d.y + 30, 26, 18); // 노트북
    // 앉아 있으면 의자 표시
    if (a.status === "일하는 중" || a.status === "승인 대기") {
      ctx.fillStyle = "#cbd5e1"; ctx.fillRect(d.x + 36, d.y + 64, 36, 10);
    }
  });

  // 직원 캐릭터
  const now = Date.now();
  employees.forEach((e, i) => {
    const a = actorFor(e, i);
    // 이동
    const dx = a.tx - a.x, dy = a.ty - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 2) {
      const step = Math.min(2.2, dist);
      a.x += (dx / dist) * step; a.y += (dy / dist) * step;
    } else if (a.queue && a.queue.length > 0) {
      const next = a.queue.shift();
      a.tx = next.x; a.ty = next.y;
      if (next.stop === "일하는 중") {
        a.status = "일하는 중";
        a.bubble = "일하는 중…";
        a.bubbleUntil = Date.now() + 4000;
        a.workUntil = Date.now() + 4500 + Math.random() * 2000;
      } else {
        a.bubble = next.stop;
        a.bubbleUntil = Date.now() + 2000;
      }
    } else if (a.status === "일하는 중" && a.workUntil && now > a.workUntil) {
      finishTask(a, a.taskId);
      a.workUntil = 0;
    } else if (a.status === "대기 중" && now > a.wanderAt) {
      // 가끔 천천히 돌아다님
      a.tx = 60 + Math.random() * 520;
      a.ty = 60 + Math.random() * 440;
      a.wanderAt = now + 6000 + Math.random() * 8000;
    }
    // 몸
    ctx.beginPath(); ctx.arc(a.x, a.y, 20, 0, Math.PI * 2);
    ctx.fillStyle = e.color; ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = "bold 15px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(e.name[0], a.x, a.y + 5);
    ctx.textAlign = "left";
    ctx.fillStyle = "#0f172a"; ctx.font = "12px sans-serif";
    ctx.fillText(e.name, a.x - 16, a.y + 34);
    ctx.fillStyle = a.status === "대기 중" ? "#64748b" : a.status === "승인 대기" ? "#dc2626" : "#b45309";
    ctx.beginPath(); ctx.arc(a.x + 14, a.y - 14, 5, 0, Math.PI * 2); ctx.fill();
    // 말풍선
    if (a.bubble && now < a.bubbleUntil) {
      ctx.font = "13px sans-serif";
      const w = ctx.measureText(a.bubble).width + 18;
      const bx = Math.min(Math.max(a.x - w / 2, 4), W - w - 4);
      const by = a.y - 58;
      ctx.fillStyle = "#fff"; ctx.strokeStyle = "#94a3b8";
      ctx.beginPath(); ctx.roundRect(bx, by, w, 26, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#0f172a"; ctx.fillText(a.bubble, bx + 9, by + 18);
    }
  });
  requestAnimationFrame(drawOffice);
}

canvas.addEventListener("click", (ev) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((ev.clientX - rect.left) / rect.width) * W;
  const y = ((ev.clientY - rect.top) / rect.height) * H;
  const hit = employees.find((e) => {
    const a = actors.get(e.id);
    return a && Math.hypot(a.x - x, a.y - y) < 28;
  });
  if (!hit) return;
  const a = actors.get(hit.id);
  a.bubble = `안녕하세요, ${hit.name}입니다. 역할: ${hit.role || "나중에 세팅"}`;
  a.bubbleUntil = Date.now() + 3500;
  addChat(hit.name, `안녕하세요! 저는 ${hit.name}(${hit.service})입니다. 역할은 “${hit.role || "나중에 세팅"}”예요. 아래에서 일을 맡겨주세요.`, "");
});

// ---------- 폼 / 모달 ----------
document.getElementById("assign-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const input = document.getElementById("assign-input");
  const text = input.value.trim();
  if (!text) return;
  const important = document.getElementById("important-check").checked;
  assignTask(text, important, assigneeSelect.value || null);
  input.value = "";
  document.getElementById("important-check").checked = false;
});

document.getElementById("btn-clear-chat").addEventListener("click", () => {
  if (!confirm("채팅 기록을 모두 지울까요? 직원과 일 목록은 남습니다.")) return;
  chat = []; save(LS_CHAT, chat); renderChat();
});

const empModal = document.getElementById("employee-modal");
document.getElementById("btn-employees").addEventListener("click", () => empModal.classList.remove("hidden"));
document.getElementById("btn-close-modal").addEventListener("click", () => empModal.classList.add("hidden"));
empModal.addEventListener("click", (ev) => { if (ev.target === empModal) empModal.classList.add("hidden"); });

const helpModal = document.getElementById("help-modal");
document.getElementById("btn-help").addEventListener("click", () => helpModal.classList.remove("hidden"));
document.getElementById("btn-close-help").addEventListener("click", () => helpModal.classList.add("hidden"));
helpModal.addEventListener("click", (ev) => { if (ev.target === helpModal) helpModal.classList.add("hidden"); });

document.getElementById("add-employee-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const name = document.getElementById("new-name").value.trim();
  if (!name) return;
  if (employees.some((e) => e.name === name)) { alert("같은 이름의 직원이 이미 있습니다."); return; }
  employees.push({
    id: uid(),
    name,
    service: document.getElementById("new-service").value,
    color: document.getElementById("new-color").value,
    role: "나중에 세팅",
  });
  save(LS_EMPLOYEES, employees);
  document.getElementById("new-name").value = "";
  renderAll();
  addChat("시스템", `${name} 직원이 추가됐습니다. 역할은 직원 관리에서 나중에 정하세요.`, "system");
});

// ---------- 연결 상태 ----------
async function refreshAgentStatus() {
  const ul = document.getElementById("agent-status-ul");
  const statusEl = document.getElementById("tauri-status");
  const inTauri = !!window.__TAURI__?.core?.invoke;
  statusEl.textContent = inTauri ? "Tauri 연결됨" : "브라우저 미리보기 (Tauri 없음)";
  const info = await tauriInvoke("get_app_info", {});
  if (info) statusEl.textContent += ` · ${info.name} v${info.version}`;
  ul.innerHTML = "";
  for (const agent of ["claude", "codex"]) {
    const li = document.createElement("li");
    const res = await tauriInvoke("check_agent_cli", { agent });
    if (res && res.found) {
      li.textContent = `${agent}: 찾음 (${res.path || ""}) — 로그인된 세션으로만 실행`;
    } else if (inTauri) {
      li.textContent = `${agent}: 없음 — 설치 후 로그인 필요`;
    } else {
      li.textContent = `${agent}: 브라우저에서는 확인 불가 — Windows 앱에서 확인`;
    }
    ul.appendChild(li);
  }
}

function tickClock() {
  document.getElementById("office-clock").textContent =
    new Date().toLocaleString("ko-KR", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

// ---------- 시작 ----------
renderAll();
if (chat.length === 0) {
  addChat("방글이", "AI 오피스에 오신 걸 환영합니다! 저는 방글이입니다. 아래에서 “클로드야, 이 글 다듬어줘”처럼 일을 맡겨보세요. 역할은 직원 관리에서 나중에 정할 수 있어요.", "");
  addChat("시스템", "기본 직원 4명: 클로드, 코덱스, 피클, 방글이. 역할은 모두 “나중에 세팅”입니다.", "system");
}
tickClock();
setInterval(tickClock, 30000);
refreshAgentStatus();
requestAnimationFrame(drawOffice);
