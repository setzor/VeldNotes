<div align="center">

<img src="src-tauri/icons/icon.png" alt="VeldNotes icon — an autumn leaf" width="160" />

# 🍁 VeldNotes

**A cozy, local-first daily journal for your desktop.**

*Open it and it's today's page. Type. Close it. That's the whole loop.* 🍂

Windows & Linux · no accounts · no streaks · no guilt

</div>

---

## ✨ Why VeldNotes?

Inspired by the calm minimalism of a pocket notebook: warm kraft-paper
tones, grass-gold accents, a readable serif, generous whitespace.
Your journal is a plain folder of rich-text files that **you own** —
plain JSON, greppable, and easy to back up. No cloud, no lock-in, no
"day 0 of your streak" guilt trips.

## 📥 Download

Grab the latest release from the **[Releases](https://github.com/setzor/VeldNotes/releases)** page.

| Platform | Format | Install |
|---|---|---|
| 🐧 Linux (any distro) | `.AppImage` | `chmod +x VeldNotes_*.AppImage && ./VeldNotes_*.AppImage` |
| 🐧 Debian / Ubuntu / Mint | `.deb` | `sudo dpkg -i VeldNotes_*.deb` (or double-click) |
| 🐧 Fedora / RHEL / openSUSE | `.rpm` | `sudo rpm -i VeldNotes-*.rpm` (or `sudo dnf install VeldNotes-*.rpm`) |
| 🐧 Linux (Flatpak) | `.flatpak` | `flatpak install VeldNotes_*.flatpak` |
| 🪟 Windows | `.msi` | Double-click the `.msi` installer (all-users, needs admin) |
| 🪟 Windows | `.exe` | Double-click the `-setup.exe` — can install per-user into `%LOCALAPPDATA%` without admin |

## 🧺 Tech stack

- **[Tauri 2](https://tauri.app)** app shell (WebView2 on Windows, WebKitGTK on Linux)
- **Rust** core 🦀 — all app logic (storage, entries, media, autosave coordination)
  lives in Tauri commands under `src-tauri/src/`. The frontend is a thin UI layer.
- **TypeScript** frontend (`src/`) with a **[TipTap](https://tiptap.dev)** editor
  (chosen over Milkdown for its smaller dependency surface, excellent ProseMirror
  integration, and straightforward extension API for our custom image node)
- Plain CSS for the cozy theme (light + dark, follows system preference)

## 📂 Data format (your files, your data)

Everything lives in a single plain folder:

```
<data-dir>/
├── entries/
│   ├── 2024-01-05.json    ← one rich-text document per day, named YYYY-MM-DD.json
│   ├── 2024-03-08.json
│   └── ...
└── media/
    ├── <sha256>.png       ← pasted images, content-hash filenames (deduplicated)
    └── ...
```

- **Entries** are rich-text documents (TipTap/ProseMirror JSON) — headings,
  bold/italic/underline, highlights, colors, alignment, links, lists, quotes,
  code, tables, images, and free-form canvas sketches. Expressive formatting
  survives save/load round-trips losslessly, which Markdown could not
  represent. Older Markdown entries (`YYYY-MM-DD.md`) are imported
  automatically the first time they are opened.
- **Media** pasted into an entry is written to `media/` under its SHA-256
  content hash, so identical images are stored once. The entry file references
  it with a relative media reference: `../media/<sha256>.png`.
  Images are never base64-embedded.
- **Data directory**: on Linux `~/.local/share/veldnotes/`, on Windows
  `%APPDATA%\com.veldnotes.app\` (resolved via Tauri's path APIs — no hardcoded
  paths). You can point `grep` or any JSON tooling at this folder.

## 🛠️ Development

Prerequisites: [Rust](https://rustup.rs), [Node.js](https://nodejs.org) +
[pnpm](https://pnpm.io), and the Tauri system dependencies
([Linux](https://tauri.app/start/prerequisites/#linux) — `libwebkit2gtk-4.1-dev`,
`libgtk-3-dev`, `libsoup-3.0-dev`, `librsvg2-dev`; Windows needs the
[WebView2](https://developer.microsoft.com/microsoft-edge/webview2/) runtime,
usually preinstalled).

```bash
pnpm install
pnpm tauri dev        # dev workflow (Vite + Rust, hot reload)
```

Other commands:

```bash
pnpm test             # frontend unit tests (vitest)
pnpm typecheck        # TypeScript check
pnpm build            # production frontend build
pnpm tauri build      # bundle installers (.deb/.rpm/.AppImage, .msi/.exe)
cd src-tauri && cargo test   # Rust core unit tests
```

### ⏱️ Measuring startup and save cost

An opt-in timing harness is built in, so UI work can be judged on numbers
instead of guesses. With `pnpm tauri dev` it is already on; a release build
needs `?perf=1` or `localStorage.setItem("veldnotes.perf", "1")`. In the
webview DevTools console:

```js
__veldperf.report()   // boot, navigation, keystroke and save timings
__veldperf.reset()    // clear samples before a clean run
```

Storage-side phases (manifest, write, fsync, rename) print to stderr when the
app is launched with `VELDNOTES_PERF=1`, so a slow save can be attributed to
the filesystem rather than the UI.

Each label reports count / min / median / p90 / max:

| Label | Covers |
|---|---|
| `app.startup` | first script evaluation until the window is revealed |
| `boot.total`, `boot.bootstrap` | the whole startup and its single command |
| `boot.firstEntry`, `editor.create` | building the editor and mounting the first day |
| `window.show` | `show()` + `setFocus()` |
| `date.open`, `date.flush`, `date.get`, `date.editorSwap` | one day switch, split by stage |
| `notebook.switch` | switching notebooks |
| `image.asset`, `image.load` | time for an image to appear (asset protocol vs fallback) |
| `save.write` | the save round trip as the user feels it |
| `edit.serialize` | document serialization, now once per save |
| `edit.deletecheck`, `toolbar.update` | per-keystroke work that has to stay small |
| `todo.refresh` | reloading the to-do panel |

## 🔄 Auto-updates

VeldNotes can update itself in place — no re-downloading installers. A few
seconds after launch (and from the About dialog's **Install update** button)
the app checks the signed update manifest at
`releases/latest/download/latest.json`. When a newer version is found it asks
before installing:

- **Linux (AppImage):** the new AppImage replaces the old one and the app
  restarts. (deb/rpm/Flatpak builds update through their package manager
  instead.)
- **Windows:** the app exits and the NSIS installer runs with a passive
  progress bar, then relaunches.

Updates are signed with a minisign keypair; the app verifies the signature
before installing anything.

### Signing keys

Updates are signed with a minisign keypair. The public key lives in
`src-tauri/tauri.conf.json` → `plugins.updater.pubkey`; the private key is stored
as the `TAURI_SIGNING_PRIVATE_KEY` GitHub Actions **repository secret** (never
committed). To rotate the keypair:

```bash
pnpm tauri signer generate -w ~/.tauri/veldnotes.key
# 1. copy the contents of ~/.tauri/veldnotes.key.pub into
#    src-tauri/tauri.conf.json -> plugins.updater.pubkey
# 2. update the TAURI_SIGNING_PRIVATE_KEY repository secret with the contents
#    of ~/.tauri/veldnotes.key (Settings → Secrets → Actions)
#    (add TAURI_SIGNING_PRIVATE_KEY_PASSWORD too if you set a password)
```

**Back up the private key somewhere safe.** If it is lost, existing installs
can never receive signed updates again.

### Cutting a release

Push a `v*` tag whose version matches `src-tauri/tauri.conf.json`.
`.github/workflows/release.yml` builds every target with
`createUpdaterArtifacts` enabled (injected via `--config`, so local/CI builds
never require the key). `tauri-action` signs the updater artifacts, uploads the
installers and their `.sig` signatures, and **auto-generates `latest.json`**
(version, notes, and per-platform/per-installer download URLs + signatures).
Publish the draft release and the update goes live.

To build a signed installer locally:

```bash
TAURI_SIGNING_PRIVATE_KEY=~/.tauri/veldnotes.key \
  pnpm tauri build --bundles appimage \
  --config '{"bundle":{"createUpdaterArtifacts":true}}'
```

## 🗂️ Project structure

```
src-tauri/            Rust core (Tauri commands, storage, media)
  src/entry.rs        date handling + entry file naming (YYYY-MM-DD.json)
  src/media.rs        SHA-256 hashing, extension sniffing, dedup filenames
  src/store.rs        filesystem layer: atomic entry writes, media store
  src/commands.rs     Tauri commands exposed to the frontend
  src/perf.rs         opt-in phase timer for the storage hot paths
  src/lib.rs          app wiring
src/                  TypeScript frontend (thin UI layer)
  main.ts             boot: one bootstrap command, then reveal + today's page
  editor.ts           TipTap editor + expressive formatting + canvas block
  freeform.ts         placed blocks: dropped media and stacked text keep x/y
  typography.ts       per-selection font family/size marks
  legacyMarkdown.ts   one-time import of old Markdown entries
  canvas.ts           free-form canvas editor overlay (Excalidraw, MIT)
  media.ts            media references -> asset-protocol URLs (no IPC bytes)
  clipboard.ts        image/sketch cut & copy with real clipboard payloads
  autosave.ts         debounced autosave: deferred serialization, in-flight chaining
  paste.ts            image paste/drop -> Rust media store
  api.ts              typed wrappers around Tauri commands
  dates.ts            date helpers
  perf.ts             opt-in timing harness for UI hot paths
  styles.css          cozy theme (light + dark)
```

## ⚡ Performance invariants

The frontend is a thin layer over the Rust core, and a handful of deliberate
choices keep it that way. Each exists because an earlier version paid for it on
every keystroke, launch or day switch; undoing one brings that cost back.

- **One editor per session.** `ensureEditor` in `main.ts` builds the TipTap
  editor once and `loadContent` swaps the day, rebuilding the editor state so
  the undo history belongs to the entry on screen. Rebuilding the editor per day
  also rebuilt the schema and every image and sketch node view.
- **Serialization happens at save time.** `Autosave.update` takes a
  `ContentSource` thunk, so typing only queues work plus a cheap walk of the
  ProseMirror document for the delete button (`entrycontent.ts`). The document
  is serialized once per save. Anything expensive added to the `onUpdate` path
  reintroduces a per-keystroke cost.
- **Media is never shipped over IPC to be displayed.** `media.ts` resolves a
  `../media/<hash>` reference to an asset-protocol URL, one `media_path` lookup
  per notebook and filename, cached until the notebook changes. `read_media`
  returns raw bytes and serves only clipboard copy/cut and the fallback when an
  asset URL fails. Returning bytes as a JSON array for display would make a 3 MB
  photo a 10.7 MB payload again.
- **Disk work stays off the main thread.** Commands that touch the filesystem
  are `#[tauri::command(async)]`; only `today_date`, `data_dir` and
  `open_external` stay synchronous. `Store` sits behind one mutex and caches the
  notebook manifest in memory, refreshing it on write, so saving an entry no
  longer re-reads `notebooks.json`.
- **One round trip per screen change.** Startup and notebook switching both use
  the single `bootstrap` command, which returns today's date, the notebook list,
  the active notebook, the entry dates and the entry.
- **Startup does only layout.** The window is revealed once the entry is
  mounted, the sticker picker is built on first open, and the GitHub release
  check runs when About is opened rather than at launch.
- **Asset protocol scope stays narrow.** `assetProtocol.scope` is the journal
  data root (`$APPDATA/**`, `$DATA/**`); widening it to `$HOME/**` would expose
  every file under the user's home to the webview.

**Known remaining cost: sketch weight.** A canvas sketch keeps its scene (capped
at 2 MB) and an SVG preview (capped at 120 KB) inside the day's JSON, so every
save rewrites them. Typing no longer pays for it, saving still does. Fixing that
means changing the "one self-contained JSON per day" data format, which is a
product decision rather than a cleanup.

## 📱 Design notes for future mobile

All storage and logic live in the Rust core (Tauri commands); the frontend only
calls commands. UI components avoid desktop-only assumptions where cheap. No
desktop-only dependencies are in the core. Tauri 2 supports iOS/Android later
with the same Rust core and web UI (reference architecture:
[Meron](https://github.com/nonbili/meron)).

## 🚧 Out of scope (v0.1)

Sync, accounts, encryption, PDF export, search, streaks, plugins.

## 📜 License

See [LICENSE](LICENSE).

---

<div align="center">

🍂 *Happy journaling.* 🍂

</div>
