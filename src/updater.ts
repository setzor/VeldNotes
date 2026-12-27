import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

const STARTUP_CHECK_DELAY_MS = 5000;

let overlayEl: HTMLDivElement | null = null;
let promptViewEl: HTMLDivElement | null = null;
let progressViewEl: HTMLDivElement | null = null;
let versionEl: HTMLElement | null = null;
let notesEl: HTMLElement | null = null;
let progressBarEl: HTMLDivElement | null = null;
let progressTextEl: HTMLElement | null = null;
let progressCloseEl: HTMLButtonElement | null = null;

let pendingUpdate: Update | null = null;
let installing = false;

export function installAutoUpdater(): void {
  buildOverlay();
  window.setTimeout(() => {
    void promptForUpdate();
  }, STARTUP_CHECK_DELAY_MS);
}

/**
 * Check for an update and show the install prompt when one is available.
 * `onUnavailable` runs when no signed update could be found (offline, dev
 * build, or no published manifest yet) so callers can offer a fallback.
 */
export async function promptForUpdate(onUnavailable?: () => void): Promise<void> {
  if (installing) return;
  if (overlayEl && !overlayEl.hidden) return;
  buildOverlay();

  let update: Update | null = null;
  try {
    update = await check();
  } catch (err) {
    console.debug("update check failed", err);
    onUnavailable?.();
    return;
  }
  if (!update) {
    onUnavailable?.();
    return;
  }
  showPrompt(update);
}

function buildOverlay(): void {
  if (overlayEl) return;

  overlayEl = document.createElement("div");
  overlayEl.id = "update-overlay";
  overlayEl.hidden = true;

  const dialog = document.createElement("div");
  dialog.id = "update-dialog";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-label", "Update VeldNotes");
  dialog.innerHTML = `
    <div id="update-prompt-view">
      <div id="update-title">Update available</div>
      <div id="update-version"></div>
      <div id="update-notes"></div>
      <div id="update-actions">
        <button id="update-later" type="button">Later</button>
        <button id="update-install" type="button">Install update</button>
      </div>
    </div>
    <div id="update-progress-view" hidden>
      <div id="update-title">Installing update&hellip;</div>
      <div id="update-progress-track"><div id="update-progress-bar"></div></div>
      <div id="update-progress-text"></div>
      <div id="update-actions">
        <button id="update-progress-close" type="button" hidden>Close</button>
      </div>
    </div>
  `;
  overlayEl.appendChild(dialog);
  document.body.appendChild(overlayEl);

  promptViewEl = dialog.querySelector<HTMLDivElement>("#update-prompt-view");
  progressViewEl = dialog.querySelector<HTMLDivElement>("#update-progress-view");
  versionEl = dialog.querySelector<HTMLElement>("#update-version");
  notesEl = dialog.querySelector<HTMLElement>("#update-notes");
  progressBarEl = dialog.querySelector<HTMLDivElement>("#update-progress-bar");
  progressTextEl = dialog.querySelector<HTMLElement>("#update-progress-text");
  progressCloseEl = dialog.querySelector<HTMLButtonElement>("#update-progress-close");

  dialog.querySelector("#update-later")?.addEventListener("click", closeOverlay);
  dialog.querySelector("#update-install")?.addEventListener("click", () => {
    void installPending();
  });
  progressCloseEl?.addEventListener("click", closeOverlay);

  overlayEl.addEventListener("mousedown", (event) => {
    if (event.target === overlayEl && !installing) closeOverlay();
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && overlayEl && !overlayEl.hidden && !installing) {
      closeOverlay();
      event.stopPropagation();
    }
  });
}

function showPrompt(update: Update): void {
  pendingUpdate = update;
  if (versionEl) versionEl.textContent = `VeldNotes v${update.version} is ready to install.`;
  if (notesEl) {
    notesEl.textContent = update.body ?? "";
    notesEl.hidden = !update.body;
  }
  showView("prompt");
  if (overlayEl) overlayEl.hidden = false;
  overlayEl?.querySelector<HTMLButtonElement>("#update-install")?.focus();
}

function showView(view: "prompt" | "progress"): void {
  if (promptViewEl) promptViewEl.hidden = view !== "prompt";
  if (progressViewEl) progressViewEl.hidden = view !== "progress";
}

function closeOverlay(): void {
  if (installing) return;
  if (overlayEl) overlayEl.hidden = true;
  pendingUpdate = null;
}

async function installPending(): Promise<void> {
  const update = pendingUpdate;
  if (!update || installing) return;
  installing = true;
  showView("progress");
  setProgress(0, "Downloading…");

  let downloaded = 0;
  let contentLength = 0;
  try {
    await update.downloadAndInstall((event) => {
      switch (event.event) {
        case "Started": {
          contentLength = event.data.contentLength ?? 0;
          downloaded = 0;
          setProgress(0, "Downloading…");
          break;
        }
        case "Progress": {
          downloaded += event.data.chunkLength ?? 0;
          const pct = contentLength > 0 ? downloaded / contentLength : 0;
          setProgress(pct, `Downloading… ${Math.round(pct * 100)}%`);
          break;
        }
        case "Finished": {
          setProgress(1, "Installing…");
          break;
        }
      }
    });
    // On Windows the app exits during install; on Linux the AppImage is
    // replaced in place, so restart into the new version.
    await relaunch();
  } catch (err) {
    console.error("update install failed", err);
    installing = false;
    setProgress(0, "Update failed. Please try again later.");
    if (progressCloseEl) progressCloseEl.hidden = false;
  }
}

function setProgress(fraction: number, text: string): void {
  if (progressBarEl) progressBarEl.style.width = `${Math.round(fraction * 100)}%`;
  if (progressTextEl) progressTextEl.textContent = text;
}
