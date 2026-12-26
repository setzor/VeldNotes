// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(async () => ({})),
  isTauri: () => false,
  convertFileSrc: (path: string) => path,
}));
import { createEditor } from "./editor";
import { docHasContent } from "./entrycontent";

describe("delete button visibility", () => {
  it("hides for an empty day", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const editor = createEditor(host, "", { onUpdate: () => {} });
    expect(docHasContent(editor.state.doc)).toBe(false);
    editor.destroy();
  });

  it("shows for an image-only day", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const editor = createEditor(host, "", { onUpdate: () => {} });
    editor
      .chain()
      .insertContent({
        type: "image",
        attrs: { src: "../media/only.png", alt: "pic" },
      })
      .run();
    expect(docHasContent(editor.state.doc)).toBe(true);
    editor.destroy();
  });

  it("shows for a canvas-only day", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const editor = createEditor(host, "", { onUpdate: () => {} });
    editor.chain().insertCanvas().run();
    expect(docHasContent(editor.state.doc)).toBe(true);
    editor.destroy();
  });

  it("shows for a placed empty paragraph", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const editor = createEditor(host, "", { onUpdate: () => {} });
    editor
      .chain()
      .insertContent({
        type: "paragraph",
        attrs: { freeformPos: "100,150" },
      })
      .run();
    expect(docHasContent(editor.state.doc)).toBe(true);
    editor.destroy();
  });
});
