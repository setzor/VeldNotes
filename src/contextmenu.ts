import type { Editor } from "@tiptap/core";
import type { NotebookMeta } from "./api";
import { frostedPrompt } from "./prompt";
import {
  copyCanvas,
  copyImage,
  cutCanvas,
  cutImage,
  deleteCanvas,
} from "./clipboard";

interface MenuEntry {
  label: string;
  run: () => void;
  disabled?: boolean;
  danger?: boolean;
}

function hasSelection(): boolean {
  const sel = window.getSelection();
  return !!sel && !sel.isCollapsed && sel.toString().trim() !== "";
}

function editableTarget(target: HTMLElement): HTMLElement | null {
  return target.closest(
    "input, textarea, [contenteditable]:not([contenteditable='false']), .entry-editor",
  );
}

export interface SidebarActions {
  openNotebookSettings: () => void;
  newNotebook: () => void;
  previousMonth: () => void;
  nextMonth: () => void;
  goToday: () => void;
}

export interface TodoActions {
  toggleDone: (id: string) => void;
  addToToday: (id: string) => void;
  deleteTodo: (id: string) => void;
}

let sidebarActions: SidebarActions | null = null;
let todoActions: TodoActions | null = null;
let getEditor: () => Editor | null = () => null;

export function setSidebarActions(actions: SidebarActions): void {
  sidebarActions = actions;
}

export function setTodoActions(actions: TodoActions): void {
  todoActions = actions;
}

export function setEditorAccessor(accessor: () => Editor | null): void {
  getEditor = accessor;
}

function buildEntries(target: HTMLElement): MenuEntry[] {
  const entries: MenuEntry[] = [];
  const editable = editableTarget(target);
  const inEditor = !!target.closest(".entry-editor");
  const img = target.closest(".entry-image");

  if (img) {
    const reference =
      (img.querySelector("img")?.dataset.pendingSrc as string) ?? "";
    entries.push({
      label: "Cut image",
      run: () => void cutImage(getEditor(), reference),
    });
    entries.push({
      label: "Copy image",
      run: () => void copyImage(getEditor(), reference),
    });
    return entries;
  }

  const canvas = target.closest<HTMLElement>(".entry-canvas");
  if (canvas) {
    entries.push({
      label: "Cut sketch",
      run: () => cutCanvas(getEditor(), canvas),
    });
    entries.push({
      label: "Copy sketch",
      run: () => copyCanvas(getEditor(), canvas),
    });
    entries.push({
      label: "Delete sketch",
      danger: true,
      run: () => deleteCanvas(getEditor(), canvas),
    });
    return entries;
  }

  // --- to-do item context (before the editable branch: items hold a checkbox) --

  const todoItem = target.closest<HTMLElement>(".todo-item");
  const actions = todoActions;
  if (todoItem && actions) {
    const id = todoItem.dataset.todoId ?? "";
    const done = todoItem.dataset.todoDone === "true";
    entries.push(
      {
        label: done ? "Mark as incomplete" : "Mark as done",
        run: () => actions.toggleDone(id),
      },
      {
        label: "Add to today's note",
        run: () => actions.addToToday(id),
      },
      {
        label: "Delete",
        danger: true,
        run: () => actions.deleteTodo(id),
      },
    );
    return entries;
  }

  // --- sticker context (inside the editor, but not text editing) ----------------

  const stickerEl = target.closest<HTMLElement>(".entry-sticker");
  if (stickerEl && inEditor) {
    const editor = getEditor();
    const pos = editor ? editor.view.posAtDOM(stickerEl, 0) : -1;
    const stickerNode = pos >= 0 && editor ? editor.state.doc.nodeAt(pos) : null;
    if (editor && pos >= 0 && stickerNode && stickerNode.type.name === "sticker") {
      const setAttr = (attrs: Record<string, unknown>): void => {
        editor.view.dispatch(
          editor.state.tr.setNodeMarkup(pos, undefined, {
            ...stickerNode.attrs,
            ...attrs,
          }),
        );
      };
      entries.push(
        { label: "Bring to front", run: () => setAttr({ z: 1 }) },
        { label: "Send behind text", run: () => setAttr({ z: 0 }) },
        {
          label: "Delete sticker",
          danger: true,
          run: () =>
            editor
              .chain()
              .focus()
              .deleteRange({ from: pos, to: pos + stickerNode.nodeSize })
              .run(),
        },
      );
      return entries;
    }
  }

  if (editable || inEditor) {
    entries.push(
      { label: "Cut", run: () => void document.execCommand("cut") },
      { label: "Copy", run: () => void document.execCommand("copy") },
      {
        label: "Paste",
        run: () => {
          const editableEl = editable;
          void (async () => {
            // Prefer the webview's native paste event: it carries files
            // (images) as well as text, and the editor's own handlers convert
            // image files into image nodes. Fall back to plain-text insert.
            const ok = document.execCommand("paste");
            if (ok || !editableEl) return;
            try {
              const text = await navigator.clipboard.readText();
              if (text) document.execCommand("insertText", false, text);
            } catch {
              // clipboard unavailable: nothing to do
            }
          })();
        },
      },
      {
        label: "Select all",
        run: () => {
          if (editable instanceof HTMLInputElement || editable instanceof HTMLTextAreaElement) {
            editable.select();
          } else {
            document.execCommand("selectAll");
          }
        },
      },
    );
    if (inEditor) {
      const editor = getEditor();
      if (editor) {
        const chain = () => editor.chain().focus();
        entries.push(
          {
            label: "Bold",
            run: () => chain().toggleBold().run(),
          },
          {
            label: "Italic",
            run: () => chain().toggleItalic().run(),
          },
          {
            label: "Underline",
            run: () => chain().toggleUnderline().run(),
          },
          {
            label: "Highlight",
            run: () => chain().toggleHighlight().run(),
          },
          {
            label: "Code",
            run: () => chain().toggleCode().run(),
          },
          {
            label: "Link…",
            run: () => {
              void (async () => {
                const previous = editor.getAttributes("link").href as
                  | string
                  | undefined;
                const href = await frostedPrompt(
                  "Link URL",
                  previous ?? "https://",
                );
                if (href === null) return;
                if (href === "") {
                  chain().extendMarkRange("link").unsetLink().run();
                  return;
                }
                chain().extendMarkRange("link").setLink({ href }).run();
              })();
            },
          },
        );
      } else {
        entries.push(
          { label: "Bold", run: () => void document.execCommand("bold") },
          { label: "Italic", run: () => void document.execCommand("italic") },
        );
      }
    }
    return entries;
  }

  // --- sidebar contexts -------------------------------------------------------

  const onCalendar = !!target.closest("#calendar");
  const onCover = !!target.closest("#cover");
  const onShelfItem = target.closest<HTMLElement>(".shelf-item");
  const inShelf = !!target.closest("#shelf-popover");

  if (inShelf && onShelfItem && sidebarActions) {
    entries.push({
      label: "Notebook settings…",
      run: () => {
        window.dispatchEvent(
          new CustomEvent("veldnotes:edit-notebook", {
            detail: { id: onShelfItem.dataset.id },
          }),
        );
      },
    });
    return entries;
  }

  if ((onCover || onCalendar) && sidebarActions) {
    if (onCover) {
      entries.push({
        label: "Notebook settings…",
        run: sidebarActions.openNotebookSettings,
      });
      entries.push({
        label: "Switch notebook…",
        run: () => {
          window.dispatchEvent(new CustomEvent("veldnotes:open-shelf"));
        },
      });
    }
    if (onCalendar) {
      entries.push(
        { label: "Previous month", run: sidebarActions.previousMonth },
        { label: "Next month", run: sidebarActions.nextMonth },
        { label: "Jump to today", run: sidebarActions.goToday },
      );
    }
    entries.push({
      label: "New notebook…",
      run: sidebarActions.newNotebook,
    });
    return entries;
  }

  if (target.closest("#theme-popover, #theme-btn")) {
    return entries;
  }

  entries.push({
    label: "Copy",
    run: () => void document.execCommand("copy"),
    disabled: !hasSelection(),
  });
  entries.push({
    label: "Select all",
    run: () => void document.execCommand("selectAll"),
  });
  return entries;
}

export function installContextMenu(): void {
  const menu = document.createElement("div");
  menu.id = "context-menu";
  menu.hidden = true;
  document.body.appendChild(menu);

  const close = (): void => {
    menu.hidden = true;
    menu.textContent = "";
  };

  document.addEventListener("contextmenu", (event) => {
    const target = event.target as HTMLElement;
    if (!target) return;
    event.preventDefault();
    const entries = buildEntries(target);
    if (entries.length === 0) return;

    menu.textContent = "";
    for (const entry of entries) {
      const item = document.createElement("button");
      item.type = "button";
      item.className =
        "ctx-item" +
        (entry.disabled ? " disabled" : "") +
        (entry.danger ? " danger" : "");
      item.textContent = entry.label;
      item.disabled = entry.disabled === true;
      item.addEventListener("click", (event) => {
        event.stopPropagation();
        close();
        entry.run();
      });
      menu.appendChild(item);
    }

    menu.hidden = false;
    const rect = menu.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let x = event.clientX;
    let y = event.clientY;
    if (x + rect.width > vw - 8) x = Math.max(8, vw - rect.width - 8);
    if (y + rect.height > vh - 8) y = Math.max(8, vh - rect.height - 8);
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;
    (menu.firstElementChild as HTMLElement | null)?.focus();
  });

  document.addEventListener("mousedown", (event) => {
    if (!menu.hidden && !menu.contains(event.target as Node)) close();
  });
  window.addEventListener("blur", close);
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !menu.hidden) {
      close();
      event.stopPropagation();
    }
  });
}

export type { NotebookMeta };
