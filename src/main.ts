import "./styles.css";
import { Editor } from "@tiptap/core";
import {
  bootstrap,
  createNotebook,
  deleteEntry,
  getEntry,
  listEntries,
  renameNotebook,
  saveEntry,
  type NotebookMeta,
} from "./api";
import { Autosave, type ContentSource, type SaveStatus } from "./autosave";
import { createEditor, loadContent, setEditorSpellcheck } from "./editor";
import {
  addMonths,
  calendarGrid,
  formatLong,
  isValidDateString,
  monthKey,
  monthLabel,
  localeFirstWeekday,
  shiftDate,
  weekdayLabels,
} from "./dates";
import {
  applyTheme,
  loadMode,
  loadThemeId,
  Mode,
  ThemeId,
  watchSystemMode,
} from "./theme";
import {
  coverColors,
  COVER_EMOJIS,
  DEFAULT_COVER,
  fetchNotebooks,
  loadLastNotebook,
  renderCoverChoices,
  renderShelf,
  saveLastNotebook,
} from "./shelf";
import { createToolbar, setToolbarNotebook } from "./toolbar";
import { attachCoverTitleEditing } from "./covertitle";
import { shouldSkipShortcut } from "./shortcuts";
import { applyNotebookMeta } from "./notebookmeta";
import { installAbout, openAbout } from "./about";
import { applyTodoSettings, installTodos, refreshTodos } from "./todos";
import { installStickerPicker } from "./stickers";
import { installCalPicker, isCalPickerOpen, toggleCalPicker } from "./calpicker";
import { installAppSettings, openAppSettings, getAppSettings } from "./appsettings";
import type { AppSettings } from "./settings";
import { applyDefaultFontStack, fontStack } from "./fonts";
import { installContextMenu, setEditorAccessor, setSidebarActions } from "./contextmenu";
import { installNotebookSettings, openNotebookSettings } from "./notebooksettings";
import { attachSubtitleEditing, loadSubtitleFor } from "./subtitle";
import {
  initPerf,
  perfEnabled,
  report,
  startTimer,
  time,
} from "./perf";
import { docHasContent } from "./entrycontent";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { installSearch, openSearch, isSearchOpen } from "./search";
import { installExportPdf, exportCurrentEntryPdf } from "./exportpdf";

let currentDate = "";
let todayStr = "";
let viewedMonth = "";
let activeNotebookId = "default";
let notebooks: NotebookMeta[] = [];
let editor: Editor | null = null;
let autosave: Autosave | null = null;
let refreshToolbar: (() => void) | null = null;
let datesWithEntries = new Set<string>();
let firstWeekday = localeFirstWeekday();

const calGridEl = document.querySelector<HTMLDivElement>("#cal-grid")!;
const calWeekdaysEl = document.querySelector<HTMLDivElement>("#cal-weekdays")!;
const calTitleEl = document.querySelector<HTMLButtonElement>("#cal-title")!;
const calPrevEl = document.querySelector<HTMLButtonElement>("#cal-prev")!;
const calNextEl = document.querySelector<HTMLButtonElement>("#cal-next")!;
const coverEl = document.querySelector<HTMLDivElement>("#cover")!;
const coverBrandEl = document.querySelector<HTMLDivElement>("#cover-brand")!;
const coverSubEl = document.querySelector<HTMLDivElement>("#cover-sub")!;
const coverStatsEl = document.querySelector<HTMLDivElement>("#cover-stats")!;
const entryDateEl = document.querySelector<HTMLSpanElement>("#entry-date")!;
const saveStateEl = document.querySelector<HTMLSpanElement>("#save-state")!;
const editorHostEl = document.querySelector<HTMLDivElement>("#editor-host")!;
const prevDayEl = document.querySelector<HTMLButtonElement>("#prev-day")!;
const nextDayEl = document.querySelector<HTMLButtonElement>("#next-day")!;
const todayBtnEl = document.querySelector<HTMLButtonElement>("#today-btn")!;
const deleteBtnEl = document.querySelector<HTMLButtonElement>("#delete-btn")!;
const confirmOverlayEl = document.querySelector<HTMLDivElement>("#confirm-overlay")!;
const confirmTitleEl = document.querySelector<HTMLDivElement>("#confirm-title")!;
const confirmBodyEl = document.querySelector<HTMLDivElement>("#confirm-body")!;
const confirmOkEl = document.querySelector<HTMLButtonElement>("#confirm-ok")!;
const confirmCancelEl = document.querySelector<HTMLButtonElement>("#confirm-cancel")!;
const settingsBtnEl = document.querySelector<HTMLButtonElement>("#settings-btn")!;
const aboutBtnEl = document.querySelector<HTMLButtonElement>("#about-btn")!;
const searchBtnEl = document.querySelector<HTMLButtonElement>("#search-btn")!;
const exportPdfBtnEl = document.querySelector<HTMLButtonElement>("#export-pdf-btn")!;
const toolbarEl = document.querySelector<HTMLDivElement>("#toolbar")!;
const shelfPopEl = document.querySelector<HTMLDivElement>("#shelf-popover")!;
const shelfGridEl = document.querySelector<HTMLDivElement>("#shelf-grid")!;
const shelfFormEl = document.querySelector<HTMLFormElement>("#shelf-form")!;
const shelfNameEl = document.querySelector<HTMLInputElement>("#shelf-name")!;
const shelfCoversEl = document.querySelector<HTMLDivElement>("#shelf-covers")!;
const shelfEmojisEl = document.querySelector<HTMLDivElement>("#shelf-emojis")!;
const coverEmojiEl = document.querySelector<HTMLSpanElement>("#cover-emoji")!;

function refreshDeleteButton(): void {
  const end = startTimer("edit.deletecheck");
  deleteBtnEl.hidden = !editor || !docHasContent(editor.state.doc);
  end();
}

let lastSaveStatus: SaveStatus | null = null;

function setSaveStatus(status: SaveStatus): void {
  if (status === lastSaveStatus) return;
  lastSaveStatus = status;
  const labels: Record<SaveStatus, string> = {
    idle: "",
    saving: "saving…",
    saved: "saved",
    error: "save failed",
  };
  saveStateEl.textContent = labels[status];
  saveStateEl.dataset.status = status;
}

function activeNotebook(): NotebookMeta | undefined {
  return notebooks.find((n) => n.id === activeNotebookId);
}

function renderCover(): void {
  const nb = activeNotebook();
  const [a, b] = coverColors(nb?.cover ?? "kraft");
  coverEl.style.setProperty("--cover-a", a);
  coverEl.style.setProperty("--cover-b", b);
  coverEmojiEl.textContent = nb?.emoji ?? "";
  coverEmojiEl.hidden = !nb?.emoji;
  coverBrandEl.textContent = nb?.name ?? "My Journal";
  const count = datesWithEntries.size;
  coverStatsEl.textContent =
    count === 1 ? "1 entry written" : `${count} entries written`;
}

async function refreshEntries(): Promise<void> {
  const metas = await listEntries(activeNotebookId);
  datesWithEntries = new Set(metas.map((m) => m.date));
  renderCover();
}

function renderWeekdays(): void {
  calWeekdaysEl.textContent = "";
  for (const label of weekdayLabels(firstWeekday)) {
    const span = document.createElement("span");
    span.textContent = label;
    calWeekdaysEl.appendChild(span);
  }
}

function renderCalendar(): void {
  calTitleEl.textContent = monthLabel(viewedMonth);
  calGridEl.textContent = "";
  for (const date of calendarGrid(viewedMonth, firstWeekday)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cal-day";
    btn.dataset.date = date;
    btn.textContent = String(Number(date.slice(8, 10)));
    btn.title = formatLong(date);
    if (monthKey(date) !== viewedMonth) btn.classList.add("outside");
    if (date === todayStr) btn.classList.add("today");
    if (datesWithEntries.has(date)) btn.classList.add("has-entry");
    if (date === currentDate) btn.classList.add("active");
    btn.addEventListener("click", () => void openDate(date));
    calGridEl.appendChild(btn);
  }
}

function setViewedMonth(month: string): void {
  viewedMonth = month;
  renderCalendar();
}

function docSource(): ContentSource {
  const doc = editor?.state.doc ?? null;
  return () => {
    const end = startTimer("edit.serialize");
    const json = JSON.stringify(doc?.toJSON() ?? null);
    end();
    return json;
  };
}

function ensureEditor(): Editor {
  if (editor) return editor;
  editor = createEditor(editorHostEl, "", {
    onUpdate: () => {
      autosave?.update(docSource());
      refreshDeleteButton();
    },
  });
  setEditorSpellcheck(editor, appSettings.spellcheck);
  return editor;
}

function mountEntry(date: string, content: string): void {
  const current = ensureEditor();
  loadContent(current, content);
  currentDate = date;
  entryDateEl.textContent = formatLong(date);
  autosave = new Autosave(
    (next) =>
      time("save.write", () => saveEntry(activeNotebookId, date, next)),
    setSaveStatus,
    appSettings.autosaveDelayMs,
  );
  autosave.markLoaded(content);
  setSaveStatus("idle");
  todayBtnEl.disabled = currentDate === todayStr;
  if (monthKey(currentDate) !== viewedMonth) {
    setViewedMonth(monthKey(currentDate));
  } else {
    renderCalendar();
  }
  refreshDeleteButton();
  refreshToolbar?.();
  current.commands.focus("end");
}

async function openDate(date: string): Promise<void> {
  if (!isValidDateString(date) || date === currentDate) return;
  const endOpen = startTimer("date.open");
  if ((await time("date.flush", () => autosave?.flushNow() ?? true)) === false) {
    return;
  }
  const payload = await time("date.get", () =>
    getEntry(activeNotebookId, date),
  );
  const endSwap = startTimer("date.editorSwap");
  mountEntry(payload.date, payload.content);
  endSwap();
  endOpen();
}

/* --- notebook shelf --------------------------------------------------------- */

let newNotebookCover = "kraft";

function renderShelfPopover(): void {
  renderShelf(shelfGridEl, notebooks, activeNotebookId, {
    onSwitch: (id) => {
      void switchNotebook(id);
      shelfPopEl.hidden = true;
    },
    onMetaChange: (meta) => {
      if (applyNotebookMeta(notebooks, meta)) renderCover();
    },
  });
}

async function switchNotebook(id: string): Promise<void> {
  if (id === activeNotebookId) return;
  if ((await autosave?.flushNow()) === false) return;
  const start = await time("notebook.switch", () => bootstrap(id));
  activeNotebookId = start.active_notebook;
  notebooks = start.notebooks;
  todayStr = start.today;
  saveLastNotebook(activeNotebookId);
  setToolbarNotebook(activeNotebookId);
  datesWithEntries = new Set(start.dates);
  currentDate = "";
  renderCover();
  renderCoverSubtitle();
  setViewedMonth(monthKey(todayStr));
  mountEntry(start.entry.date, start.entry.content);
}

coverEl.addEventListener("click", () => {
  renderShelfPopover();
  shelfPopEl.hidden = !shelfPopEl.hidden;
});

/* --- editable cover text --------------------------------------------------- */

 

function renderCoverSubtitle(): void {
  coverSubEl.textContent = loadSubtitleFor(activeNotebookId);
}

renderCoverSubtitle();

for (const el of [coverBrandEl, coverSubEl]) {
  el.addEventListener("click", (event) => event.stopPropagation());
  el.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      el.blur();
    }
  });
}

attachCoverTitleEditing(coverBrandEl, {
  getNotebook: (id) => notebooks.find((n) => n.id === id),
  getActiveNotebookId: () => activeNotebookId,
  renameNotebook: (id, name) => renameNotebook(id, name),
  onRenamed: (id, meta) => {
    const nb = notebooks.find((n) => n.id === id);
    if (nb) nb.name = meta.name;
    renderCover();
    renderShelfPopover();
  },
  onReverted: () => {},
});

attachSubtitleEditing(coverSubEl, () => activeNotebookId);

document.addEventListener("click", (event) => {
  if (!shelfPopEl.hidden) {
    const target = event.target as HTMLElement;
    if (!shelfPopEl.contains(target) && !coverEl.contains(target)) {
      shelfPopEl.hidden = true;
    }
  }
});

shelfFormEl.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = shelfNameEl.value.trim();
  if (!name) return;
  void createNotebook(name, newNotebookCover, newNotebookEmoji).then(async (meta) => {
    notebooks = await fetchNotebooks();
    shelfNameEl.value = "";
    syncCoverChoices(DEFAULT_COVER);
    renderShelfPopover();
    await switchNotebook(meta.id);
    shelfPopEl.hidden = true;
  });
});

function syncCoverChoices(selected: string): void {
  newNotebookCover = renderCoverChoices(shelfCoversEl, {
    selected,
    onChange: (cover) => {
      newNotebookCover = cover;
    },
  });
}

syncCoverChoices(DEFAULT_COVER);

let newNotebookEmoji: string | null = null;
{
  const none = document.createElement("button");
  none.type = "button";
  none.className = "emoji-none";
  none.title = "No emoji";
  none.textContent = "\u00d7";
  none.addEventListener("click", () => {
    newNotebookEmoji = null;
    shelfEmojisEl.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
    none.classList.add("active");
  });
  shelfEmojisEl.appendChild(none);
  for (const em of COVER_EMOJIS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "emoji-pick";
    b.title = "sticker";
    b.textContent = em;
    b.addEventListener("click", () => {
      newNotebookEmoji = em;
      shelfEmojisEl.querySelectorAll("button").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
    });
    shelfEmojisEl.appendChild(b);
  }
}

/* --- app settings --------------------------------------------------------- */

let currentThemeId: ThemeId = loadThemeId();
let currentMode: Mode = loadMode();
let appSettings: AppSettings = getAppSettings();

function refreshFirstWeekday(): void {
  firstWeekday =
    appSettings.firstWeekday === "locale"
      ? localeFirstWeekday()
      : appSettings.firstWeekday;
}

function applyEditorDefaults(): void {
  document.documentElement.style.setProperty(
    "--editor-font-size",
    `${appSettings.editorFontSize}px`,
  );
  applyDefaultFontStack(fontStack(appSettings.editorFontId || "journal"));
}

installAbout();

installTodos({
  getEditor: () => editor,
  getCurrentDate: () => currentDate,
  getNotebookId: () => activeNotebookId,
});

installStickerPicker(() => editor);

installAppSettings({
  onSettingsChanged: (updated) => {
    appSettings = updated;
    applyEditorDefaults();
    if (editor) setEditorSpellcheck(editor, updated.spellcheck);
    refreshFirstWeekday();
    applyTodoSettings(updated);
    void refreshTodos(todayStr);
    renderWeekdays();
    renderCalendar();
  },
  onThemeChanged: (theme, mode) => {
    currentThemeId = theme;
    currentMode = mode;
  },
});

refreshFirstWeekday();
applyEditorDefaults();

settingsBtnEl.addEventListener("click", () => {
  openAppSettings();
});

aboutBtnEl.addEventListener("click", () => {
  openAbout();
});

/* --- search & PDF export ---------------------------------------------------- */

installSearch({
  getNotebookId: () => activeNotebookId,
  onResultClick: (date) => void openDate(date),
});

installExportPdf({
  getNotebookId: () => activeNotebookId,
  getCurrentDate: () => currentDate,
  getNotebookName: () => activeNotebook()?.name ?? "Journal",
  onStatus: (message, isError) => {
    setSaveStatus(isError ? "error" : "idle");
    saveStateEl.textContent = message;
    if (!isError) {
      setTimeout(() => {
        if (saveStateEl.textContent === message) setSaveStatus("idle");
      }, 3000);
    }
  },
});

searchBtnEl.addEventListener("click", () => {
  openSearch();
});

exportPdfBtnEl.addEventListener("click", () => {
  void exportCurrentEntryPdf();
});

watchSystemMode(() => {
  if (currentMode === "auto") applyTheme(currentThemeId, currentMode);
});

/* --- frosted custom context menu --------------------------------------------- */

installContextMenu();
setEditorAccessor(() => editor);

setSidebarActions({
  openNotebookSettings: () => {
    const nb = activeNotebook();
    if (nb) openNotebookSettings(nb);
  },
  newNotebook: () => {
    renderShelfPopover();
    shelfPopEl.hidden = false;
    shelfNameEl.focus();
  },
  previousMonth: () => setViewedMonth(addMonths(viewedMonth, -1)),
  nextMonth: () => setViewedMonth(addMonths(viewedMonth, 1)),
  goToday: () => {
    setViewedMonth(monthKey(todayStr));
    void openDate(todayStr);
  },
});

installNotebookSettings({
  onSaved: (meta) => {
    const nb = notebooks.find((n) => n.id === meta.id);
    if (nb) {
      nb.name = meta.name;
      nb.cover = meta.cover;
      nb.emoji = meta.emoji ?? null;
    }
    if (meta.id === activeNotebookId) {
      renderCover();
      renderCoverSubtitle();
    }
    renderShelfPopover();
  },
});

window.addEventListener("veldnotes:edit-notebook", (event) => {
  const id = (event as CustomEvent<{ id: string }>).detail.id;
  const nb = notebooks.find((n) => n.id === id);
  if (nb) {
    shelfPopEl.hidden = true;
    openNotebookSettings(nb);
  }
});

window.addEventListener("veldnotes:open-shelf", () => {
  renderShelfPopover();
  shelfPopEl.hidden = false;
});

// The toolbar font/size dropdowns now apply per-selection (see typography.ts);
// the document-wide defaults live in app settings and are applied via CSS vars.

/* --- delete day's note with confirmation ------------------------------------ */

function askConfirm(title: string, body: string): Promise<boolean> {
  return new Promise((resolve) => {
    confirmTitleEl.textContent = title;
    confirmBodyEl.textContent = body;
    confirmOverlayEl.hidden = false;
    confirmCancelEl.focus();
    const done = (answer: boolean): void => {
      confirmOverlayEl.hidden = true;
      confirmOkEl.removeEventListener("click", onOk);
      confirmCancelEl.removeEventListener("click", onCancel);
      confirmOverlayEl.removeEventListener("mousedown", onOverlay);
      window.removeEventListener("keydown", onKey);
      resolve(answer);
    };
    const onOk = (): void => done(true);
    const onCancel = (): void => done(false);
    const onOverlay = (event: MouseEvent): void => {
      if (event.target === confirmOverlayEl) done(false);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") done(false);
      if (event.key === "Enter") done(true);
    };
    confirmOkEl.addEventListener("click", onOk);
    confirmCancelEl.addEventListener("click", onCancel);
    confirmOverlayEl.addEventListener("mousedown", onOverlay);
    window.addEventListener("keydown", onKey);
  });
}

deleteBtnEl.addEventListener("click", () => {
  void (async () => {
    if (!currentDate || !autosave) return;
    const label = formatLong(currentDate);
    const sure = await askConfirm(
      "Delete this note?",
      `This permanently deletes the entry for ${label} from this notebook. This cannot be undone.`,
    );
    if (!sure) return;
    autosave.cancel();
    try {
      await deleteEntry(activeNotebookId, currentDate);
    } catch (err) {
      console.error("delete failed", err);
      return;
    }
    const deletedDate = currentDate;
    currentDate = "";
    setSaveStatus("idle");
    await refreshEntries();
    renderCover();
    await openDate(deletedDate);
  })();
});

/* --- navigation -------------------------------------------------------------- */

calPrevEl.addEventListener("click", () =>
  setViewedMonth(addMonths(viewedMonth, -1)),
);
calNextEl.addEventListener("click", () =>
  setViewedMonth(addMonths(viewedMonth, 1)),
);
installCalPicker({
  getViewedMonth: () => viewedMonth,
  onPick: (month) => setViewedMonth(month),
  onJumpToday: () => setViewedMonth(monthKey(todayStr)),
});

calTitleEl.addEventListener("click", () => {
  toggleCalPicker(calTitleEl);
});
prevDayEl.addEventListener("click", () =>
  void openDate(shiftDate(currentDate, -1)),
);
nextDayEl.addEventListener("click", () =>
  void openDate(shiftDate(currentDate, 1)),
);
todayBtnEl.addEventListener("click", () => void openDate(todayStr));

const OVERLAY_IDS = [
  "about-overlay",
  "app-settings-overlay",
  "nb-settings-overlay",
  "prompt-overlay",
  "context-menu",
  "search-overlay",
];

window.addEventListener("keydown", (event) => {
  // Ctrl/Cmd+F opens search (works even when other overlays are open).
  if ((event.ctrlKey || event.metaKey) && event.key === "f") {
    event.preventDefault();
    openSearch();
    return;
  }
  if (
    shouldSkipShortcut(event, {
      isPopoverOpen: () => !shelfPopEl.hidden || isCalPickerOpen() || isSearchOpen(),
      isDialogOpen: () => {
        if (!confirmOverlayEl.hidden) return true;
        return OVERLAY_IDS.some((id) => {
          const el = document.getElementById(id);
          return el !== null && !el.hidden;
        });
      },
    })
  ) {
    return;
  }
  if (event.key === "ArrowLeft") void openDate(shiftDate(currentDate, -1));
  else if (event.key === "ArrowRight") void openDate(shiftDate(currentDate, 1));
  else if (event.key === "t") void openDate(todayStr);
});

/* --- boot --------------------------------------------------------------------- */

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

/** Reveal the window once the themed shell is laid out, so the user never
 * sees a white flash before the theme applies. */
async function revealWindow(): Promise<void> {
  await nextFrame();
  const end = startTimer("window.show");
  const win = getCurrentWindow();
  await win.show();
  await win.setFocus();
  end();
}

async function boot(): Promise<void> {
  const endBoot = startTimer("boot.total");
  const start = await time("boot.bootstrap", () =>
    bootstrap(loadLastNotebook()),
  );
  todayStr = start.today;
  notebooks = start.notebooks;
  activeNotebookId = start.active_notebook;
  setToolbarNotebook(activeNotebookId);
  datesWithEntries = new Set(start.dates);
  renderCover();
  renderWeekdays();
  setViewedMonth(monthKey(todayStr));
  await time("boot.firstEntry", () =>
    mountEntry(start.entry.date, start.entry.content),
  );
  await revealWindow().catch(() => {});
  endBoot();
}

async function start(): Promise<void> {
  try {
    await boot();
  } catch (err) {
    console.error("boot failed", err);
    await revealWindow().catch(() => {});
  }
}

window.addEventListener("DOMContentLoaded", () => {
  initPerf();
  const endStartup = startTimer("app.startup");
  applyTheme(currentThemeId, currentMode);
  refreshToolbar = createToolbar(toolbarEl, () => editor);
  void start().then(() => {
    endStartup();
    if (perfEnabled()) report();
  });
});

window.addEventListener("beforeunload", () => {
  void autosave?.flushNow();
});
