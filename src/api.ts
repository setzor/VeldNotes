import { invoke } from "@tauri-apps/api/core";

export interface EntryPayload {
  date: string;
  content: string;
  exists: boolean;
}

export interface EntryMeta {
  date: string;
}

export interface NotebookMeta {
  id: string;
  name: string;
  cover: string;
  emoji?: string | null;
}

export interface BootstrapPayload {
  today: string;
  active_notebook: string;
  notebooks: NotebookMeta[];
  dates: string[];
  entry: EntryPayload;
}

export interface MediaPayload {
  reference: string;
  filename: string;
}

export function todayDate(): Promise<string> {
  return invoke<string>("today_date");
}

export function dataDir(): Promise<string> {
  return invoke<string>("data_dir");
}

export function openExternal(url: string): Promise<void> {
  return invoke<void>("open_external", { url });
}

export function bootstrap(
  lastNotebook: string | null,
): Promise<BootstrapPayload> {
  return invoke<BootstrapPayload>("bootstrap", { lastNotebook });
}

export function listNotebooks(): Promise<NotebookMeta[]> {
  return invoke<NotebookMeta[]>("list_notebooks");
}

export function createNotebook(
  name: string,
  cover: string,
  emoji?: string | null,
): Promise<NotebookMeta> {
  return invoke<NotebookMeta>("create_notebook", { name, cover, emoji: emoji ?? null });
}

export function setNotebookEmoji(
  id: string,
  emoji: string | null,
): Promise<NotebookMeta> {
  return invoke<NotebookMeta>("set_notebook_emoji", { id, emoji });
}

export function renameNotebook(
  id: string,
  name: string,
): Promise<NotebookMeta> {
  return invoke<NotebookMeta>("rename_notebook", { id, name });
}

export function setNotebookCover(
  id: string,
  cover: string,
): Promise<NotebookMeta> {
  return invoke<NotebookMeta>("set_notebook_cover", { id, cover });
}

export function getEntry(
  notebook: string,
  date: string,
): Promise<EntryPayload> {
  return invoke<EntryPayload>("get_entry", { notebook, date });
}

export function saveEntry(
  notebook: string,
  date: string,
  content: string,
): Promise<EntryPayload> {
  return invoke<EntryPayload>("save_entry", { notebook, date, content });
}

export function deleteEntry(notebook: string, date: string): Promise<boolean> {
  return invoke<boolean>("delete_entry", { notebook, date });
}

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
  completed_on: string | null;
}

export function listTodos(): Promise<TodoItem[]> {
  return invoke<TodoItem[]>("list_todos");
}

export function addTodo(text: string): Promise<TodoItem> {
  return invoke<TodoItem>("add_todo", { text });
}

export function setTodoDone(
  id: string,
  done: boolean,
  date: string | null,
): Promise<TodoItem[]> {
  return invoke<TodoItem[]>("set_todo_done", { id, done, date });
}

export function deleteTodo(id: string): Promise<TodoItem[]> {
  return invoke<TodoItem[]>("delete_todo", { id });
}

export function deleteCompletedTodos(): Promise<TodoItem[]> {
  return invoke<TodoItem[]>("delete_completed_todos");
}

export function listEntries(notebook: string): Promise<EntryMeta[]> {
  return invoke<EntryMeta[]>("list_entries", { notebook });
}

export function saveMedia(
  notebook: string,
  bytes: Uint8Array,
  ext: string | null,
): Promise<MediaPayload> {
  return invoke<MediaPayload>("save_media", { notebook, bytes, ext });
}

export function mediaPath(
  notebook: string,
  reference: string,
): Promise<string> {
  return invoke<string>("media_path", { notebook, reference });
}

export interface MediaData {
  data: Uint8Array;
  mime: string;
}

const MIME_BY_EXTENSION: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  svg: "image/svg+xml",
};

/** Media files are stored as `<sha256>.<ext>`, so the extension is the type
 * marker; anything else is served as opaque bytes. */
function mediaMime(reference: string): string {
  const name = reference.slice(reference.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  const ext = dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
  return MIME_BY_EXTENSION[ext] ?? "application/octet-stream";
}

function toBytes(raw: ArrayBuffer | Uint8Array | number[]): Uint8Array {
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  return Uint8Array.from(raw);
}

export async function readMedia(
  notebook: string,
  reference: string,
): Promise<MediaData> {
  const raw = await invoke<ArrayBuffer | Uint8Array | number[]>("read_media", {
    notebook,
    reference,
  });
  return { data: toBytes(raw), mime: mediaMime(reference) };
}

export function mediaDataUrl(data: Uint8Array, mime: string): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < data.length; i += chunk) {
    binary += String.fromCharCode(...data.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

export interface SearchResult {
  date: string;
  snippet: string;
}

export function searchEntries(
  notebook: string,
  query: string,
): Promise<SearchResult[]> {
  return invoke<SearchResult[]>("search_entries", { notebook, query });
}

export function exportEntryPdf(
  notebook: string,
  date: string,
  path: string,
): Promise<void> {
  return invoke<void>("export_entry_pdf", { notebook, date, path });
}
