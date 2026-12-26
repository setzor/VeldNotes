// @vitest-environment happy-dom
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  getVersion: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(async () => ({})),
  isTauri: () => false,
  convertFileSrc: (path: string) => path,
}));

vi.mock("@tauri-apps/api/app", () => ({ getVersion: mocks.getVersion }));

import { installAbout, openAbout } from "./about";

function releaseResponse(tag: string): { ok: boolean; json: () => Promise<unknown> } {
  return { ok: true, json: async () => ({ tag_name: tag }) };
}

beforeAll(() => {
  mocks.getVersion.mockResolvedValue("0.2.2");
  vi.stubGlobal("fetch", mocks.fetch);
  installAbout();
});

beforeEach(() => {
  mocks.fetch.mockReset();
  mocks.fetch.mockResolvedValue(releaseResponse("v0.3.0"));
});

describe("about page", () => {
  it("does no work at install time", () => {
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.getVersion).not.toHaveBeenCalled();
  });

  it("checks for updates only when opened", async () => {
    openAbout();
    await vi.waitFor(() => {
      expect(mocks.fetch).toHaveBeenCalledTimes(1);
    });
    expect(mocks.fetch.mock.calls[0][0]).toBe(
      "https://api.github.com/repos/setzor/VeldNotes/releases/latest",
    );
    await vi.waitFor(() => {
      const status = document.querySelector("#about-update");
      expect(status?.textContent).toBe("A newer version is available: v0.3.0");
    });
    expect(document.querySelector("#about-version")?.textContent).toBe("v0.2.2");
    const download = document.querySelector<HTMLButtonElement>("#about-download");
    expect(download?.hidden).toBe(false);
  });

  it("reports when the app is current", async () => {
    mocks.fetch.mockResolvedValue(releaseResponse("v0.2.2"));
    openAbout();
    await vi.waitFor(() => {
      expect(document.querySelector("#about-update")?.textContent).toBe(
        "You're up to date \u2728",
      );
    });
    const download = document.querySelector<HTMLButtonElement>("#about-download");
    expect(download?.hidden).toBe(true);
  });

  it("survives a failed check and re-checks on reopen", async () => {
    mocks.fetch.mockRejectedValueOnce(new Error("offline"));
    openAbout();
    await vi.waitFor(() => {
      expect(document.querySelector("#about-update")?.textContent).toBe(
        "Couldn't check for updates right now.",
      );
    });

    mocks.fetch.mockResolvedValue(releaseResponse("v0.3.0"));
    openAbout();
    await vi.waitFor(() => {
      expect(document.querySelector("#about-update")?.textContent).toBe(
        "A newer version is available: v0.3.0",
      );
    });
    expect(mocks.getVersion).toHaveBeenCalledTimes(1);
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  });
});
