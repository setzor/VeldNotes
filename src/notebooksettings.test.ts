// @vitest-environment happy-dom
import { beforeAll, describe, expect, it, vi } from "vitest";

const { coverWrites } = vi.hoisted(() => ({ coverWrites: [] as string[] }));

vi.mock("./api", () => ({
  renameNotebook: vi.fn(async (id: string, name: string) => ({
    id,
    name,
    cover: "purple",
    emoji: null,
  })),
  setNotebookCover: vi.fn(async (id: string, cover: string) => {
    coverWrites.push(cover);
    return { id, name: "N", cover, emoji: null };
  }),
  setNotebookEmoji: vi.fn(async (id: string) => ({
    id,
    name: "N",
    cover: "purple",
    emoji: null,
  })),
}));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(async () => ({})),
  isTauri: () => false,
  convertFileSrc: (path: string) => path,
}));
import { closeSettings, installNotebookSettings, openNotebookSettings } from "./notebooksettings";
import { coverColors, DEFAULT_COVER } from "./shelf";

function activeDots(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("#nb-covers .cover-dot")).filter(
    (d) => d.classList.contains("active"),
  );
}

function notebook(cover: string) {
  return { id: "n", name: "N", cover, emoji: null };
}

beforeAll(() => {
  installNotebookSettings({ onSaved: () => {} });
});

describe("notebook settings cover dots", () => {
  it("selects the notebook's own cover every time it opens", () => {
    openNotebookSettings(notebook("dusk"));
    expect(activeDots().map((d) => d.title)).toEqual(["Dusk"]);

    const rose = Array.from(document.querySelectorAll<HTMLElement>("#nb-covers .cover-dot")).find(
      (d) => d.title === "Rose",
    )!;
    rose.click();
    expect(activeDots().map((d) => d.title)).toEqual(["Rose"]);

    closeSettings();
    openNotebookSettings(notebook("dusk"));
    expect(activeDots().map((d) => d.title)).toEqual(["Dusk"]);
  });

  it("highlights the fallback colour for a stored value it cannot show", () => {
    openNotebookSettings(notebook("purple"));
    const preview = document.querySelector<HTMLElement>("#nb-preview")!;
    expect(activeDots().map((d) => d.title)).toEqual(["Kraft"]);
    expect(preview.style.getPropertyValue("--cover-a")).toBe(coverColors(DEFAULT_COVER)[0]);
  });

  it("leaves an untouched cover stored as it was", async () => {
    openNotebookSettings(notebook("purple"));
    document.querySelector<HTMLButtonElement>("#nb-save")!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(coverWrites).toEqual([]);
  });

  it("writes the cover once a dot is actually picked", async () => {
    coverWrites.length = 0;
    openNotebookSettings(notebook("purple"));
    const rose = Array.from(document.querySelectorAll<HTMLElement>("#nb-covers .cover-dot")).find(
      (d) => d.title === "Rose",
    )!;
    rose.click();
    document.querySelector<HTMLButtonElement>("#nb-save")!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(coverWrites).toEqual(["rose"]);
  });
});
