import { searchEntries, type SearchResult } from "./api";
import { formatLong } from "./dates";

export interface SearchCallbacks {
  getNotebookId: () => string;
  onResultClick: (date: string) => void;
}

let overlayEl: HTMLDivElement | null = null;
let inputEl: HTMLInputElement | null = null;
let resultsEl: HTMLDivElement | null = null;
let callbacks: SearchCallbacks | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let currentQuery = "";

export function installSearch(cb: SearchCallbacks): void {
  callbacks = cb;

  overlayEl = document.createElement("div");
  overlayEl.id = "search-overlay";
  overlayEl.hidden = true;

  const dialog = document.createElement("div");
  dialog.id = "search-dialog";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-label", "Search notes");
  dialog.innerHTML = `
    <div id="search-header">
      <input id="search-input" type="text" placeholder="Search notes…" autocomplete="off" spellcheck="false" />
      <button id="search-close" type="button" title="Close search" aria-label="Close search">×</button>
    </div>
    <div id="search-results"></div>
    <div id="search-hint">Type to search across all entries in this notebook</div>
  `;
  overlayEl.appendChild(dialog);
  document.body.appendChild(overlayEl);

  inputEl = dialog.querySelector<HTMLInputElement>("#search-input");
  resultsEl = dialog.querySelector<HTMLDivElement>("#search-results");

  dialog.querySelector("#search-close")?.addEventListener("click", closeSearch);

  overlayEl.addEventListener("mousedown", (event) => {
    if (event.target === overlayEl) closeSearch();
  });

  inputEl?.addEventListener("input", () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      void runSearch();
    }, 200);
  });

  inputEl?.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeSearch();
      event.stopPropagation();
    }
    if (event.key === "Enter") {
      const first = resultsEl?.querySelector<HTMLButtonElement>(".search-result");
      if (first) first.click();
    }
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && overlayEl && !overlayEl.hidden) {
      closeSearch();
      event.stopPropagation();
    }
  });
}

export function openSearch(): void {
  if (!overlayEl || !inputEl) return;
  overlayEl.hidden = false;
  inputEl.value = "";
  currentQuery = "";
  if (resultsEl) resultsEl.innerHTML = "";
  const hint = overlayEl.querySelector<HTMLElement>("#search-hint");
  if (hint) hint.hidden = false;
  inputEl.focus();
}

export function closeSearch(): void {
  if (overlayEl) overlayEl.hidden = true;
}

export function isSearchOpen(): boolean {
  return overlayEl !== null && !overlayEl.hidden;
}

async function runSearch(): Promise<void> {
  if (!inputEl || !resultsEl || !callbacks) return;
  const query = inputEl.value.trim();
  currentQuery = query;

  const hint = overlayEl?.querySelector<HTMLElement>("#search-hint");
  if (!query) {
    resultsEl.innerHTML = "";
    if (hint) hint.hidden = false;
    return;
  }
  if (hint) hint.hidden = true;

  resultsEl.innerHTML = `<div class="search-status">Searching…</div>`;

  try {
    const results = await searchEntries(callbacks.getNotebookId(), query);
    // Stale response — user kept typing.
    if (query !== currentQuery) return;
    renderResults(results, query);
  } catch (err) {
    console.error("search failed", err);
    resultsEl.innerHTML = `<div class="search-status search-error">Search failed</div>`;
  }
}

function renderResults(results: SearchResult[], query: string): void {
  if (!resultsEl) return;
  resultsEl.innerHTML = "";

  if (results.length === 0) {
    resultsEl.innerHTML = `<div class="search-status">No notes found for “${escapeHtml(query)}”</div>`;
    return;
  }

  const count = document.createElement("div");
  count.className = "search-count";
  count.textContent =
    results.length === 1 ? "1 note found" : `${results.length} notes found`;
  resultsEl.appendChild(count);

  for (const result of results) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "search-result";

    const dateEl = document.createElement("div");
    dateEl.className = "search-result-date";
    dateEl.textContent = formatLong(result.date);

    const snippetEl = document.createElement("div");
    snippetEl.className = "search-result-snippet";
    snippetEl.innerHTML = highlightMatch(result.snippet, query);

    btn.appendChild(dateEl);
    btn.appendChild(snippetEl);
    btn.addEventListener("click", () => {
      closeSearch();
      callbacks?.onResultClick(result.date);
    });
    resultsEl.appendChild(btn);
  }
}

function highlightMatch(snippet: string, query: string): string {
  const escaped = escapeHtml(snippet);
  const q = query.trim();
  if (!q) return escaped;
  const idx = escaped.toLowerCase().indexOf(escapeHtml(q).toLowerCase());
  if (idx < 0) return escaped;
  const qLen = escapeHtml(q).length;
  return (
    escaped.slice(0, idx) +
    "<mark>" +
    escaped.slice(idx, idx + qLen) +
    "</mark>" +
    escaped.slice(idx + qLen)
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
