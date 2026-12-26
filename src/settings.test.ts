// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { loadSettings } from "./settings";

const KEY = "veldnotes.appsettings";

beforeEach(() => {
  localStorage.clear();
});

describe("loadSettings", () => {
  it("defaults spellcheck to on", () => {
    expect(loadSettings().spellcheck).toBe(true);
  });

  it("keeps older stored settings that predate the spellcheck field", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        autosaveDelayMs: 1500,
        editorFontSize: 19,
        editorFontId: "georgia",
        firstWeekday: 1,
        showTodoPanel: true,
        todoPanelCollapsed: true,
      }),
    );
    const settings = loadSettings();
    expect(settings.autosaveDelayMs).toBe(1500);
    expect(settings.showTodoPanel).toBe(true);
    expect(settings.spellcheck).toBe(true);
  });

  it("respects a stored spellcheck choice", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        autosaveDelayMs: 1500,
        editorFontSize: 21,
        firstWeekday: 1,
        spellcheck: false,
      }),
    );
    const settings = loadSettings();
    expect(settings.spellcheck).toBe(false);
    expect(settings.autosaveDelayMs).toBe(1500);
  });

  it("ignores a stored spellcheck that is not a boolean", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        autosaveDelayMs: 1500,
        editorFontSize: 21,
        firstWeekday: 1,
        spellcheck: "yes",
      }),
    );
    const settings = loadSettings();
    expect(settings.spellcheck).toBe(true);
    expect(settings.autosaveDelayMs).toBe(600);
  });
});
