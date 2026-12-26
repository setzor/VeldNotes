// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mediaAssetUrl, mediaFilename, resetMediaCache } from "./media";

type Invoke = (
  cmd: string,
  args: { notebook: string; reference: string },
) => Promise<string>;

function installTauri(invoke: Invoke): void {
  const scope = globalThis as unknown as Record<string, unknown>;
  scope.isTauri = true;
  (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
    invoke,
    convertFileSrc: (path: string) =>
      `asset://localhost/${encodeURIComponent(path)}`,
  };
}

function removeTauri(): void {
  const scope = globalThis as unknown as Record<string, unknown>;
  delete scope.isTauri;
  delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
}

const MEDIA_DIR = "/home/u/.local/share/com.veldnotes.app/default/media";

beforeEach(() => {
  removeTauri();
  resetMediaCache();
});

describe("mediaFilename", () => {
  it("accepts content-hash filenames", () => {
    expect(mediaFilename("../media/9f86d081.png")).toBe("9f86d081.png");
    expect(mediaFilename("../media/abc.jpg")).toBe("abc.jpg");
    expect(mediaFilename("  ../media/abc.svg  ")).toBe("abc.svg");
  });

  it("refuses anything that is not a plain filename", () => {
    for (const bad of [
      "../media/../secret",
      "../media/sub/abc.png",
      "../media/.hidden",
      "./media/abc.png",
      "/etc/passwd",
      "abc.png",
      "../media/",
      "../media/abc.png?x=1",
      "",
    ]) {
      expect(mediaFilename(bad)).toBeNull();
    }
  });
});

describe("mediaAssetUrl", () => {
  it("resolves a file path once per notebook and filename", async () => {
    const invoke = vi.fn(
      async (_cmd: string, _args: { notebook: string; reference: string }) =>
        `${MEDIA_DIR}/abc.png`,
    );
    installTauri(invoke);

    const first = await mediaAssetUrl("default", "../media/abc.png");
    expect(first).toBe(
      "asset://localhost/%2Fhome%2Fu%2F.local%2Fshare%2Fcom.veldnotes.app%2Fdefault%2Fmedia%2Fabc.png",
    );
    const second = await mediaAssetUrl("default", "../media/abc.png");
    expect(second).toBe(first);
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke.mock.calls[0][0]).toBe("media_path");
    expect(invoke.mock.calls[0][1]).toEqual({
      notebook: "default",
      reference: "../media/abc.png",
    });
  });

  it("resolves per notebook and forgets everything on reset", async () => {
    const invoke = vi.fn(
      async (_cmd: string, args: { notebook: string; reference: string }) =>
        `/data/${args.notebook}/media/abc.png`,
    );
    installTauri(invoke);

    await mediaAssetUrl("default", "../media/abc.png");
    await mediaAssetUrl("trips", "../media/abc.png");
    expect(invoke).toHaveBeenCalledTimes(2);

    resetMediaCache();
    await mediaAssetUrl("default", "../media/abc.png");
    expect(invoke).toHaveBeenCalledTimes(3);
  });

  it("returns null outside Tauri so callers can fall back", async () => {
    expect(await mediaAssetUrl("default", "../media/abc.png")).toBeNull();
  });

  it("returns null and retries after a failed resolve", async () => {
    let fail = true;
    const invoke = vi.fn(
      async (_cmd: string, _args: { notebook: string; reference: string }) => {
        if (fail) throw new Error("boom");
        return `${MEDIA_DIR}/abc.png`;
      },
    );
    installTauri(invoke);

    expect(await mediaAssetUrl("default", "../media/abc.png")).toBeNull();

    fail = false;
    expect(await mediaAssetUrl("default", "../media/abc.png")).toBe(
      "asset://localhost/%2Fhome%2Fu%2F.local%2Fshare%2Fcom.veldnotes.app%2Fdefault%2Fmedia%2Fabc.png",
    );
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it("refuses references it cannot parse without calling into Tauri", async () => {
    const invoke = vi.fn(
      async (_cmd: string, _args: { notebook: string; reference: string }) =>
        `${MEDIA_DIR}/abc.png`,
    );
    installTauri(invoke);
    expect(await mediaAssetUrl("default", "../media/../escape.png")).toBeNull();
    expect(invoke).not.toHaveBeenCalled();
  });
});
