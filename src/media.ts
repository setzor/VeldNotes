import { convertFileSrc, isTauri } from "@tauri-apps/api/core";
import { mediaPath } from "./api";

const REFERENCE = /^\.\.\/media\/([A-Za-z0-9][A-Za-z0-9._-]*)$/;

let assetUrls = new Map<string, Promise<string>>();

/** Media filenames are content hashes; anything that is not a plain filename
 * is refused before it reaches the webview. */
export function mediaFilename(reference: string): string | null {
  const match = REFERENCE.exec(reference.trim());
  return match ? match[1] : null;
}

export function resetMediaCache(): void {
  assetUrls = new Map();
}

/** Webview-loadable URL for a media reference. The asset protocol streams the
 * file straight from disk, so image bytes no longer cross IPC as JSON. The
 * path is resolved by Rust, which also enforces that it stays inside the
 * notebook's media directory. */
export function mediaAssetUrl(
  notebook: string,
  reference: string,
): Promise<string | null> {
  const filename = mediaFilename(reference);
  if (!filename || !isTauri()) return Promise.resolve(null);
  const key = `${notebook}/${filename}`;
  const cached = assetUrls.get(key);
  if (cached) return cached;
  const pending = mediaPath(notebook, reference.trim())
    .then((path) => convertFileSrc(path))
    .catch(() => {
      assetUrls.delete(key);
      return "";
    });
  assetUrls.set(key, pending);
  return pending.then((url) => url || null);
}
