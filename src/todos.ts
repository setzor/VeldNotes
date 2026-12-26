import type { Editor } from "@tiptap/core";
import {
  addTodo,
  deleteCompletedTodos,
  deleteTodo,
  getEntry,
  listTodos,
  saveEntry,
  setTodoDone,
  todayDate,
  type TodoItem,
} from "./api";
import { setTodoActions } from "./contextmenu";
import { shiftDate } from "./dates";
import { loadSettings, saveSettings, type AppSettings } from "./settings";
import { startTimer } from "./perf";

export interface TodoHooks {
  getEditor: () => Editor | null;
  getCurrentDate: () => string;
  getNotebookId: () => string;
}

interface DocNode {
  type: string;
  content?: DocNode[];
  text?: string;
}

let hooks: TodoHooks | null = null;
let todos: TodoItem[] = [];
let todayStr = "";
let settings: AppSettings = loadSettings();
let panelEl: HTMLElement | null = null;
let tabEl: HTMLButtonElement | null = null;
let listEl: HTMLElement | null = null;
let formEl: HTMLFormElement | null = null;
let inputEl: HTMLInputElement | null = null;
let clearDoneEl: HTMLButtonElement | null = null;

export function installTodos(h: TodoHooks): void {
  hooks = h;
  panelEl = document.getElementById("todo-panel");
  tabEl = document.querySelector<HTMLButtonElement>("#todo-tab");
  listEl = document.getElementById("todo-list");
  formEl = document.querySelector<HTMLFormElement>("#todo-form");
  inputEl = document.querySelector<HTMLInputElement>("#todo-input");
  clearDoneEl = document.querySelector<HTMLButtonElement>("#todo-clear-done");

  setTodoActions({
    toggleDone: (id) => {
      const todo = todos.find((t) => t.id === id);
      if (todo) void onToggle(todo, !todo.done);
    },
    addToToday: (id) => {
      const todo = todos.find((t) => t.id === id);
      if (todo) void addToToday(todo);
    },
    deleteTodo: (id) => {
      void (async () => {
        todos = await deleteTodo(id);
        render();
      })();
    },
  });

  clearDoneEl?.addEventListener("click", () => {
    void (async () => {
      todos = await deleteCompletedTodos();
      render();
    })();
  });

  document
    .querySelector<HTMLButtonElement>("#todo-collapse")
    ?.addEventListener("click", () => setCollapsed(true));
  tabEl?.addEventListener("click", () => setCollapsed(false));

  formEl?.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = inputEl?.value.trim() ?? "";
    if (!text) return;
    void (async () => {
      await addTodo(text);
      if (inputEl) inputEl.value = "";
      await refreshTodos();
      inputEl?.focus();
    })();
  });

  applyTodoSettings(loadSettings());
  void refreshTodos();
}

export function applyTodoSettings(s: AppSettings): void {
  settings = s;
  updateVisibility();
}

function setCollapsed(collapsed: boolean): void {
  settings.todoPanelCollapsed = collapsed;
  saveSettings(settings);
  updateVisibility();
}

function updateVisibility(): void {
  if (!panelEl || !tabEl) return;
  if (!settings.showTodoPanel) {
    panelEl.hidden = true;
    tabEl.hidden = true;
    return;
  }
  panelEl.hidden = false;
  panelEl.classList.toggle("collapsed", settings.todoPanelCollapsed);
  tabEl.hidden = !settings.todoPanelCollapsed;
}

export async function refreshTodos(today?: string): Promise<void> {
  const end = startTimer("todo.refresh");
  todayStr = today || (await todayDate());
  todos = await listTodos();
  render();
  end();
}

function render(): void {
  if (!listEl) return;
  listEl.textContent = "";
  const ordered = [...todos].sort((a, b) => Number(a.done) - Number(b.done));
  for (const todo of ordered) {
    listEl.appendChild(renderItem(todo));
  }
  if (ordered.length === 0) {
    const empty = document.createElement("li");
    empty.className = "todo-empty";
    empty.textContent = "No tasks yet — add one below.";
    listEl.appendChild(empty);
  }
  if (clearDoneEl) clearDoneEl.hidden = !todos.some((t) => t.done);
}

function renderItem(todo: TodoItem): HTMLLIElement {
  const li = document.createElement("li");
  li.className = "todo-item" + (todo.done ? " done" : "");
  li.dataset.todoId = todo.id;
  li.dataset.todoDone = String(todo.done);

  const label = document.createElement("label");
  label.className = "todo-label";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = todo.done;
  checkbox.addEventListener("change", () => {
    void onToggle(todo, checkbox.checked);
  });

  const span = document.createElement("span");
  span.className = "todo-text";
  span.textContent = todo.text;

  label.appendChild(checkbox);
  label.appendChild(span);
  li.appendChild(label);

  if (todo.done && undoable(todo, todayStr)) {
    const undo = document.createElement("button");
    undo.type = "button";
    undo.className = "todo-undo";
    undo.title = "Undo — remove from that day and mark as in progress";
    undo.textContent = "\u21BA";
    undo.addEventListener("click", () => {
      void onToggle(todo, false);
    });
    li.appendChild(undo);
  }

  return li;
}

function undoable(todo: TodoItem, today: string): boolean {
  if (!todo.completed_on) return false;
  return todo.completed_on === today || todo.completed_on === shiftDate(today, -1);
}

async function onToggle(todo: TodoItem, done: boolean): Promise<void> {
  if (!hooks) return;
  const date = hooks.getCurrentDate();
  if (!date) return;
  const notebook = hooks.getNotebookId();
  try {
    todos = await setTodoDone(todo.id, done, done ? date : null);
    if (done) {
      await insertDoneLine(notebook, date, todo.text);
    } else if (todo.completed_on) {
      await removeDoneLine(notebook, todo.completed_on, todo.text);
    }
  } catch {
    // keep the previous state on failure
    todos = await listTodos();
  }
  render();
  if (done && listEl) {
    listEl.scrollTop = listEl.scrollHeight;
  }
}

function doneLineText(text: string): string {
  return `\u2611 ${text}`;
}

function todayLineText(todo: TodoItem): string {
  return `${todo.done ? "\u2611" : "\u2610"} ${todo.text}`;
}

async function addToToday(todo: TodoItem): Promise<void> {
  if (!hooks) return;
  const line = todayLineText(todo);
  const notebook = hooks.getNotebookId();
  const editor = hooks.getEditor();
  if (editor && hooks.getCurrentDate() === todayStr) {
    editor.commands.insertContentAt(editor.state.doc.content.size, {
      type: "paragraph",
      content: [{ type: "text", text: line }],
    });
    return;
  }
  const payload = await getEntry(notebook, todayStr);
  const doc = parseDoc(payload.content);
  doc.content!.push({
    type: "paragraph",
    content: [{ type: "text", text: line }],
  });
  await saveEntry(notebook, todayStr, JSON.stringify(doc));
}

function parseDoc(content: string): DocNode {
  try {
    const parsed = JSON.parse(content) as DocNode;
    if (parsed && parsed.type === "doc" && Array.isArray(parsed.content)) {
      return parsed;
    }
  } catch {
    // fall through to a fresh doc
  }
  return { type: "doc", content: [{ type: "paragraph" }] };
}

function nodeText(node: DocNode): string {
  if (node.text) return node.text;
  return (node.content ?? []).map(nodeText).join("");
}

async function insertDoneLine(
  notebook: string,
  date: string,
  text: string,
): Promise<void> {
  const line = doneLineText(text);
  const editor = hooks?.getEditor() ?? null;
  if (editor && hooks?.getCurrentDate() === date) {
    editor.commands.insertContentAt(editor.state.doc.content.size, {
      type: "paragraph",
      content: [{ type: "text", text: line }],
    });
    return;
  }
  const payload = await getEntry(notebook, date);
  const doc = parseDoc(payload.content);
  doc.content!.push({
    type: "paragraph",
    content: [{ type: "text", text: line }],
  });
  await saveEntry(notebook, date, JSON.stringify(doc));
}

async function removeDoneLine(
  notebook: string,
  date: string,
  text: string,
): Promise<void> {
  const line = doneLineText(text);
  const editor = hooks?.getEditor() ?? null;
  if (editor && hooks?.getCurrentDate() === date) {
    let from = -1;
    let to = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "paragraph" && node.textContent === line) {
        from = pos;
        to = pos + node.nodeSize;
      }
    });
    if (from >= 0) {
      if (editor.state.doc.childCount === 1) {
        editor.commands.clearContent(true);
      } else {
        editor.commands.deleteRange({ from, to });
      }
    }
    return;
  }
  const payload = await getEntry(notebook, date);
  const doc = parseDoc(payload.content);
  let idx = -1;
  doc.content!.forEach((node, i) => {
    if (node.type === "paragraph" && nodeText(node) === line) idx = i;
  });
  if (idx >= 0) {
    doc.content!.splice(idx, 1);
    if (doc.content!.length === 0) {
      doc.content = [{ type: "paragraph" }];
    }
    await saveEntry(notebook, date, JSON.stringify(doc));
  }
}
