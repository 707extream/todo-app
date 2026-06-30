const STORAGE_KEY = "todos";

const PRIORITY_LABELS = { high: "높음", medium: "중간", low: "낮음" };
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

const form = document.getElementById("todo-form");
const input = document.getElementById("todo-input");
const prioritySelect = document.getElementById("priority-select");
const list = document.getElementById("todo-list");
const emptyMessage = document.getElementById("empty-message");

let todos = loadTodos();
let draggedId = null;

// 로컬 스토리지에서 할 일 목록 불러오기
function loadTodos() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

// 로컬 스토리지에 저장
function saveTodos() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
}

// 우선순위(높음 > 중간 > 낮음) 기준 안정 정렬. 같은 등급은 배열 순서(수동 정렬) 유지
function sortedTodos() {
  return [...todos].sort(
    (a, b) =>
      PRIORITY_RANK[a.priority || "medium"] - PRIORITY_RANK[b.priority || "medium"]
  );
}

// 화면 렌더링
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

// 1) 할 일 추가
function addTodo(text, priority) {
  todos.push({
    id: Date.now().toString(),
    text,
    priority,
    completed: false,
  });
  saveTodos();
  render();
}

// 2) 할 일 완료 체크 토글
function toggleTodo(id) {
  todos = todos.map((todo) =>
    todo.id === id ? { ...todo, completed: !todo.completed } : todo
  );
  saveTodos();
  render();
}

// 우선순위 변경
function changePriority(id, priority) {
  todos = todos.map((todo) =>
    todo.id === id ? { ...todo, priority } : todo
  );
  saveTodos();
  render();
}

// 3) 할 일 삭제
function deleteTodo(id) {
  todos = todos.filter((todo) => todo.id !== id);
  saveTodos();
  render();
}

// 드래그 중 커서 위치 기준으로 삽입할 위치(앞 요소) 계산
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

// 드래그 오버: dragging 요소를 실시간으로 이동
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

// 드롭 완료: DOM 순서로 배열 재구성 + 등급 경계를 넘었으면 등급 변경
function onDragEnd() {
  const dragging = list.querySelector(".dragging");
  if (dragging) dragging.classList.remove("dragging");
  if (!draggedId) return;

  const newOrder = [...list.querySelectorAll(".todo-item")].map(
    (li) => li.dataset.id
  );

  // DOM 표시 순서대로 todos 배열 재정렬
  todos.sort((a, b) => newOrder.indexOf(a.id) - newOrder.indexOf(b.id));

  // 드래그된 항목의 등급을 새 위치의 이웃에 맞춰 조정
  const idx = newOrder.indexOf(draggedId);
  const prevId = newOrder[idx - 1];
  const nextId = newOrder[idx + 1];
  const neighborId = prevId || nextId;
  if (neighborId) {
    const neighbor = todos.find((t) => t.id === neighborId);
    const dragged = todos.find((t) => t.id === draggedId);
    if (neighbor && dragged) dragged.priority = neighbor.priority;
  }

  draggedId = null;
  saveTodos();
  render();
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  addTodo(text, prioritySelect.value);
  input.value = "";
  input.focus();
});

// 4) 데이터는 로컬 스토리지에 저장 (초기 렌더링)
render();
