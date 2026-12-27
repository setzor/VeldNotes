import { getVersion } from "@tauri-apps/api/app";
import { openExternal } from "./api";
import { promptForUpdate } from "./updater";

const REPO = "setzor/VeldNotes";
const REPO_URL = `https://github.com/${REPO}`;
const RELEASES_URL = `${REPO_URL}/releases`;

let overlayEl: HTMLDivElement | null = null;
let versionEl: HTMLElement | null = null;
let updateEl: HTMLElement | null = null;
let downloadEl: HTMLButtonElement | null = null;
let version: string | null = null;
let checking = false;

export function installAbout(): void {
  overlayEl = document.createElement("div");
  overlayEl.id = "about-overlay";
  overlayEl.hidden = true;

  const dialog = document.createElement("div");
  dialog.id = "about-dialog";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-label", "About VeldNotes");
  dialog.innerHTML = `
    <div id="about-hero">&#128161;</div>
    <div id="about-name">VeldNotes</div>
    <div id="about-tagline">A cozy, local-first daily journaling app</div>
    <p id="about-desc">
      Your notes live in a plain folder on your own machine &mdash; never uploaded,
      never locked in. Write, sketch and stick in photos, all offline.
    </p>
    <div id="about-made">Made with <span id="about-heart">&hearts;</span> by <a id="about-author" href="#">setzor</a></div>
    <div id="about-stickers">Sticker packs: <a id="about-twemoji" href="#">Fluent, OpenMoji Sticker art: <a id="about-twemoji" href="#">Twemoji</a> (CC BY 4.0) Dicebear</a> (CC BY 4.0 / CC BY-SA 4.0 / MIT)</div>

    <div id="about-version-row">
      <span class="about-label">Version</span>
      <span id="about-version">&hellip;</span>
    </div>
    <div id="about-update">Checking for updates&hellip;</div>

    <div id="nb-actions">
      <button id="about-download" type="button" hidden>Install update</button>
      <button id="about-close" type="button">Close</button>
    </div>
  `;
  overlayEl.appendChild(dialog);
  document.body.appendChild(overlayEl);

  overlayEl.addEventListener("mousedown", (event) => {
    if (event.target === overlayEl) closeAbout();
  });
  dialog.querySelector("#about-close")?.addEventListener("click", closeAbout);
  dialog.querySelector("#about-author")?.addEventListener("click", (event) => {
    event.preventDefault();
    void openExternal(REPO_URL);
  });
  dialog.querySelector("#about-twemoji")?.addEventListener("click", (event) => {
    event.preventDefault();
    void openExternal("https://openmoji.org/");
  });
  dialog
    .querySelector<HTMLButtonElement>("#about-download")
    ?.addEventListener("click", () => {
      void promptForUpdate(() => void openExternal(RELEASES_URL));
    });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && overlayEl && !overlayEl.hidden) {
      closeAbout();
      event.stopPropagation();
    }
  });

  versionEl = dialog.querySelector<HTMLElement>("#about-version");
  updateEl = dialog.querySelector<HTMLElement>("#about-update");
  downloadEl = dialog.querySelector<HTMLButtonElement>("#about-download");
}

async function refreshAbout(): Promise<void> {
  if (checking) return;
  if (version === null) {
    version = await getVersion().catch(() => "");
    if (versionEl) versionEl.textContent = version ? `v${version}` : "unknown";
  }
  if (!version || !updateEl) return;
  checking = true;
  updateEl.textContent = "Checking for updates\u2026";
  updateEl.classList.remove("update-available", "up-to-date", "update-unknown");
  if (downloadEl) downloadEl.hidden = true;
  try {
    await checkForUpdate(version, updateEl);
  } finally {
    checking = false;
  }
}

async function checkForUpdate(
  current: string,
  statusEl: HTMLElement,
): Promise<void> {
  try {
    const res = await fetch(
      `https://api.github.com/repos/${REPO}/releases/latest`,
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { tag_name?: unknown };
    const latest = String(data.tag_name ?? "").replace(/^v/, "");
    if (compareVersions(latest, current) > 0) {
      statusEl.textContent = `A newer version is available: v${latest}`;
      statusEl.classList.add("update-available");
      if (downloadEl) downloadEl.hidden = false;
    } else {
      statusEl.textContent = "You're up to date \u2728";
      statusEl.classList.add("up-to-date");
    }
  } catch {
    statusEl.textContent = "Couldn't check for updates right now.";
    statusEl.classList.add("update-unknown");
  }
}

function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

export function openAbout(): void {
  if (!overlayEl) return;
  overlayEl.hidden = false;
  void refreshAbout();
}

export function closeAbout(): void {
  if (overlayEl) overlayEl.hidden = true;
}
