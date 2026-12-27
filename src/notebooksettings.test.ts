// @vitest-environment happy-dom
import { beforeAll, describe, expect, it, vi } from "vitest";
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
});
