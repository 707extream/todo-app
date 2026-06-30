// ===== Supabase 설정 (anon public key — RLS로 보호되므로 공개 가능) =====
const SUPABASE_URL = "https://xblwokbylvlnwarxzioe.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhibHdva2J5bHZsbndhcnh6aW9lIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI3NjEzNTgsImV4cCI6MjA5ODMzNzM1OH0.a0rKiBBfhJYtb1thc4xTLQ2in9mfpxsebFOlfVmGXP0";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// 매직 링크 클릭 후 돌아올 주소 (Supabase Auth의 Site URL / Redirect URLs에 등록된 값과 일치해야 함)
const REDIRECT_URL = "https://707extream.github.io/todo-app/";

const PRIORITY_LABELS = { high: "높음", medium: "중간", low: "낮음" };
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

const form = document.getElementById("todo-form");
const input = document.getElementById("todo-input");
const prioritySelect = document.getElementById("priority-select");
const list = document.getElementById("todo-list");
const emptyMessage = document.getElementById("empty-message");

// 인증 관련 요소
const authView = document.getElementById("auth-view");
const appView = document.getElementById("app-view");
const authForm = document.getElementById("auth-form");
const emailInput = document.getElementById("email-input");
const magicBtn = document.getElementById("magic-btn");
const authMessage = document.getElementById("auth-message");
const userArea = document.getElementById("user-area");
const userEmail = document.getElementById("user-email");
const logoutBtn = document.getElementById("logout-btn");

let todos = [];
let draggedId = null;

// ===== 데이터 접근 (Supabase) =====
async function fetchTodos() {
  const { data, error } = await db.from("todos").select("*");
  if (error) {
    console.error("불러오기 실패:", error);
    return [];
  }
  return data || [];
}

// 우선순위(높음>중간>낮음) → 같은 등급은 position 오름차순
function sortedTodos() {
  return [...todos].sort((a, b) => {
    const r = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    return r !== 0 ? r : a.position - b.position;
  });
}

// ===== 렌더링 =====
function render() {
  list.innerHTML = "";
  emptyMessage.classList.toggle("hidden", todos.length > 0);

  sortedTodos().forEach((todo) => {
    const priority = todo.priority || "medium";
    const li = document.createElement("li");
    li.className = "todo-item" + (todo.completed ? " completed" : "");
    li.dataset.id = todo.id;
    li.draggable = true;

    const handle = document.createElement("span");
    handle.className = "drag-handle material-icons";
    handle.textContent = "drag_indicator";
    handle.title = "드래그하여 순서 변경";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "todo-checkbox";
    checkbox.checked = todo.completed;
    checkbox.addEventListener("change", () => toggleTodo(todo.id));

    const badge = document.createElement("select");
    badge.className = "priority-badge priority-" + priority;
    badge.title = "우선순위 변경";
    Object.entries(PRIORITY_LABELS).forEach(([value, label]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      if (value === priority) option.selected = true;
      badge.appendChild(option);
    });
    badge.addEventListener("change", () => changePriority(todo.id, badge.value));

    const span = document.createElement("span");
    span.className = "todo-text";
    span.textContent = todo.text;

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "delete-btn material-icons";
    deleteBtn.textContent = "delete";
    deleteBtn.title = "삭제";
    deleteBtn.addEventListener("click", () => deleteTodo(todo.id));

    li.append(handle, checkbox, badge, span, deleteBtn);

    li.addEventListener("dragstart", () => {
      draggedId = todo.id;
      li.classList.add("dragging");
    });
    li.addEventListener("dragend", onDragEnd);

    list.appendChild(li);
  });
}

// ===== 1) 할 일 추가 =====
async function addTodo(text, priority) {
  // 새 항목은 해당 등급 맨 뒤로 → 큰 position 값 부여
  const position = Date.now();
  const { data, error } = await db
    .from("todos")
    .insert({ text, priority, completed: false, position })
    .select()
    .single();

  if (error) {
    console.error("추가 실패:", error);
    alert("추가에 실패했습니다. (콘솔 확인)");
    return;
  }
  todos.push(data);
  render();
}

// ===== 2) 완료 토글 (낙관적 갱신) =====
async function toggleTodo(id) {
  const todo = todos.find((t) => t.id === id);
  if (!todo) return;
  const next = !todo.completed;
  todo.completed = next;
  render();

  const { error } = await db.from("todos").update({ completed: next }).eq("id", id);
  if (error) {
    console.error("완료 토글 실패:", error);
    todo.completed = !next;
    render();
  }
}

// ===== 우선순위 변경 =====
async function changePriority(id, priority) {
  const todo = todos.find((t) => t.id === id);
  if (!todo) return;
  const prev = todo.priority;
  todo.priority = priority;
  render();

  const { error } = await db.from("todos").update({ priority }).eq("id", id);
  if (error) {
    console.error("우선순위 변경 실패:", error);
    todo.priority = prev;
    render();
  }
}

// ===== 3) 삭제 (낙관적 갱신) =====
async function deleteTodo(id) {
  const idx = todos.findIndex((t) => t.id === id);
  if (idx === -1) return;
  const removed = todos[idx];
  todos.splice(idx, 1);
  render();

  const { error } = await db.from("todos").delete().eq("id", id);
  if (error) {
    console.error("삭제 실패:", error);
    todos.splice(idx, 0, removed);
    render();
  }
}

// ===== 드래그 앤 드롭 =====
function getDragAfterElement(y) {
  const items = [...list.querySelectorAll(".todo-item:not(.dragging)")];
  return items.reduce(
    (closest, child) => {
      const box = child.getBoundingClientRect();
      const offset = y - box.top - box.height / 2;
      if (offset < 0 && offset > closest.offset) {
        return { offset, element: child };
      }
      return closest;
    },
    { offset: Number.NEGATIVE_INFINITY, element: null }
  ).element;
}

list.addEventListener("dragover", (e) => {
  e.preventDefault();
  const dragging = list.querySelector(".dragging");
  if (!dragging) return;
  const after = getDragAfterElement(e.clientY);
  if (after == null) {
    list.appendChild(dragging);
  } else {
    list.insertBefore(dragging, after);
  }
});

// 드롭 완료: 새 위치의 이웃 기준으로 등급/순서(position) 계산 후 해당 행만 갱신
async function onDragEnd() {
  const dragging = list.querySelector(".dragging");
  if (dragging) dragging.classList.remove("dragging");
  const id = draggedId;
  draggedId = null;
  if (!id) return;

  const order = [...list.querySelectorAll(".todo-item")].map((li) => li.dataset.id);
  const idx = order.indexOf(id);
  const dragged = todos.find((t) => t.id === id);
  const prev = idx > 0 ? todos.find((t) => t.id === order[idx - 1]) : null;
  const next = idx < order.length - 1 ? todos.find((t) => t.id === order[idx + 1]) : null;
  if (!dragged) return;

  // 등급 결정: 앞 이웃 우선, 없으면 뒤 이웃
  const newPriority = prev ? prev.priority : next ? next.priority : dragged.priority;

  // position 결정: 같은 등급 이웃 사이면 중간값, 경계면 한쪽 기준 ±1
  const prevSame = prev && prev.priority === newPriority ? prev : null;
  const nextSame = next && next.priority === newPriority ? next : null;
  let newPosition;
  if (prevSame && nextSame) newPosition = (prevSame.position + nextSame.position) / 2;
  else if (prevSame) newPosition = prevSame.position + 1;
  else if (nextSame) newPosition = nextSame.position - 1;
  else newPosition = dragged.position;

  const before = { priority: dragged.priority, position: dragged.position };
  dragged.priority = newPriority;
  dragged.position = newPosition;
  render();

  const { error } = await db
    .from("todos")
    .update({ priority: newPriority, position: newPosition })
    .eq("id", id);
  if (error) {
    console.error("순서/등급 갱신 실패:", error);
    dragged.priority = before.priority;
    dragged.position = before.position;
    render();
  }
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  addTodo(text, prioritySelect.value);
  input.value = "";
  input.focus();
});

// ===== 인증 (매직 링크) =====
function showLoggedIn(session) {
  authView.hidden = true;
  appView.hidden = false;
  userArea.hidden = false;
  userEmail.textContent = session.user.email || "";
}

function showLoggedOut() {
  appView.hidden = true;
  userArea.hidden = true;
  authView.hidden = false;
  todos = [];
  list.innerHTML = "";
}

// 매직 링크 발송
authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = emailInput.value.trim();
  if (!email) return;

  magicBtn.disabled = true;
  authMessage.textContent = "메일 보내는 중...";
  authMessage.className = "auth-message";

  const { error } = await db.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: REDIRECT_URL },
  });

  magicBtn.disabled = false;
  if (error) {
    console.error("로그인 링크 발송 실패:", error);
    authMessage.textContent = "발송 실패: " + error.message;
    authMessage.className = "auth-message auth-message--error";
  } else {
    authMessage.textContent = `${email} 으로 로그인 링크를 보냈습니다. 메일함을 확인해 주세요.`;
    authMessage.className = "auth-message auth-message--ok";
  }
});

logoutBtn.addEventListener("click", async () => {
  await db.auth.signOut();
});

// 로그인 상태 변화 감지 → UI 전환 및 데이터 로드
db.auth.onAuthStateChange(async (event, session) => {
  if (event === "INITIAL_SESSION") return; // 최초 세션은 아래 getSession에서 처리
  if (session) {
    showLoggedIn(session);
    todos = await fetchTodos();
    render();
  } else {
    showLoggedOut();
  }
});

// ===== 초기 세션 확인 =====
(async () => {
  const { data } = await db.auth.getSession();
  if (data.session) {
    showLoggedIn(data.session);
    todos = await fetchTodos();
    render();
  } else {
    showLoggedOut();
  }
})();
