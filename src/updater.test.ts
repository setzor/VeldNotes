// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  check: vi.fn(),
  relaunch: vi.fn(),
  downloadAndInstall: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-updater", () => ({
  check: mocks.check,
}));

vi.mock("@tauri-apps/plugin-process", () => ({
  relaunch: mocks.relaunch,
}));

let promptForUpdate: typeof import("./updater").promptForUpdate;

function fakeUpdate(overrides: Record<string, unknown> = {}) {
  return {
    version: "1.0.0",
    body: "Bug fixes and improvements",
    date: "2026-01-01",
    downloadAndInstall: mocks.downloadAndInstall,
    ...overrides,
  };
}

beforeEach(async () => {
  vi.resetModules();
  mocks.check.mockReset();
  mocks.relaunch.mockReset();
  mocks.downloadAndInstall.mockReset();
  document.querySelector("#update-overlay")?.remove();
  ({ promptForUpdate } = await import("./updater"));
});

describe("updater prompt", () => {
  it("stays silent when no update is available", async () => {
    mocks.check.mockResolvedValue(null);
    await promptForUpdate();
    expect(document.querySelector<HTMLElement>("#update-overlay")?.hidden).toBe(true);
  });

  it("stays silent when the check fails (offline / dev build)", async () => {
    mocks.check.mockRejectedValue(new Error("network down"));
    await promptForUpdate();
    expect(document.querySelector<HTMLElement>("#update-overlay")?.hidden).toBe(true);
  });

  it("calls onUnavailable when no update is found", async () => {
    mocks.check.mockResolvedValue(null);
    const fallback = vi.fn();
    await promptForUpdate(fallback);
    expect(fallback).toHaveBeenCalledTimes(1);
  });

  it("calls onUnavailable when the check errors", async () => {
    mocks.check.mockRejectedValue(new Error("boom"));
    const fallback = vi.fn();
    await promptForUpdate(fallback);
    expect(fallback).toHaveBeenCalledTimes(1);
  });

  it("shows the prompt with version and notes when an update exists", async () => {
    mocks.check.mockResolvedValue(fakeUpdate());
    await promptForUpdate();
    const overlay = document.querySelector<HTMLElement>("#update-overlay")!;
    expect(overlay.hidden).toBe(false);
    expect(document.querySelector("#update-version")?.textContent).toContain("1.0.0");
    expect(document.querySelector("#update-notes")?.textContent).toBe(
      "Bug fixes and improvements",
    );
  });

  it("hides the notes block when the update has no notes", async () => {
    mocks.check.mockResolvedValue(fakeUpdate({ body: "" }));
    await promptForUpdate();
    expect(document.querySelector<HTMLElement>("#update-notes")?.hidden).toBe(true);
  });

  it("closes the prompt via the Later button", async () => {
    mocks.check.mockResolvedValue(fakeUpdate());
    await promptForUpdate();
    document.querySelector<HTMLButtonElement>("#update-later")!.click();
    expect(document.querySelector<HTMLElement>("#update-overlay")?.hidden).toBe(true);
  });

  it("downloads, installs and relaunches on Install", async () => {
    mocks.check.mockResolvedValue(fakeUpdate());
    mocks.downloadAndInstall.mockResolvedValue(undefined);
    mocks.relaunch.mockResolvedValue(undefined);
    await promptForUpdate();
    document.querySelector<HTMLButtonElement>("#update-install")!.click();
    await vi.waitFor(() => {
      expect(mocks.downloadAndInstall).toHaveBeenCalledTimes(1);
      expect(mocks.relaunch).toHaveBeenCalledTimes(1);
    });
  });

  it("reports download progress", async () => {
    mocks.check.mockResolvedValue(fakeUpdate());
    mocks.downloadAndInstall.mockImplementation(async (cb) => {
      cb({ event: "Started", data: { contentLength: 200 } });
      cb({ event: "Progress", data: { chunkLength: 100 } });
      cb({ event: "Progress", data: { chunkLength: 100 } });
      cb({ event: "Finished", data: {} });
    });
    mocks.relaunch.mockResolvedValue(undefined);
    await promptForUpdate();
    document.querySelector<HTMLButtonElement>("#update-install")!.click();
    await vi.waitFor(() => {
      expect(mocks.relaunch).toHaveBeenCalledTimes(1);
    });
  });

  it("shows an error and a close button when install fails", async () => {
    mocks.check.mockResolvedValue(fakeUpdate());
    mocks.downloadAndInstall.mockRejectedValue(new Error("bad signature"));
    await promptForUpdate();
    document.querySelector<HTMLButtonElement>("#update-install")!.click();
    await vi.waitFor(() => {
      expect(document.querySelector("#update-progress-text")?.textContent).toContain(
        "Update failed",
      );
    });
    expect(document.querySelector<HTMLElement>("#update-progress-close")?.hidden).toBe(false);
    expect(mocks.relaunch).not.toHaveBeenCalled();
  });
});
