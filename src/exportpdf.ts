import { save } from "@tauri-apps/plugin-dialog";
import { exportEntryPdf } from "./api";
import { formatLong } from "./dates";

export interface ExportPdfCallbacks {
  getNotebookId: () => string;
  getCurrentDate: () => string;
  getNotebookName: () => string;
  onStatus: (message: string, isError?: boolean) => void;
}

let callbacks: ExportPdfCallbacks | null = null;
let exporting = false;

export function installExportPdf(cb: ExportPdfCallbacks): void {
  callbacks = cb;
}

export async function exportCurrentEntryPdf(): Promise<void> {
  if (!callbacks || exporting) return;
  const date = callbacks.getCurrentDate();
  if (!date) {
    callbacks.onStatus("No entry selected", true);
    return;
  }

  const notebookName = callbacks.getNotebookName();
  const defaultName = `${notebookName}-${date}.pdf`.replace(/[^a-zA-Z0-9._-]/g, "_");

  const path = await save({
    title: "Export entry as PDF",
    defaultPath: defaultName,
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (!path) return; // user cancelled

  exporting = true;
  callbacks.onStatus("Exporting PDF…");
  try {
    await exportEntryPdf(callbacks.getNotebookId(), date, path);
    callbacks.onStatus(`Exported ${formatLong(date)}`);
  } catch (err) {
    console.error("PDF export failed", err);
    callbacks.onStatus("PDF export failed", true);
  } finally {
    exporting = false;
  }
}
