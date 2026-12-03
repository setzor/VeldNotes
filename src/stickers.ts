import { mergeAttributes, Node, type Editor } from "@tiptap/core";

export interface StickerDef {
  slug: string;
  label: string;
}

export const STICKERS: StickerDef[] = [
  { slug: "maple-leaf", label: "Maple leaf" },
  { slug: "fallen-leaf", label: "Fallen leaf" },
  { slug: "four-leaf-clover", label: "Clover" },
  { slug: "mushroom", label: "Mushroom" },
  { slug: "chestnut", label: "Chestnut" },
  { slug: "hibiscus", label: "Flower" },
  { slug: "hot-beverage", label: "Coffee" },
  { slug: "tea", label: "Tea" },
  { slug: "books", label: "Books" },
  { slug: "candle", label: "Candle" },
  { slug: "cat", label: "Cat" },
  { slug: "teddy-bear", label: "Teddy bear" },
  { slug: "snail", label: "Snail" },
  { slug: "butterfly", label: "Butterfly" },
  { slug: "house", label: "House" },
  { slug: "red-heart", label: "Heart" },
  { slug: "star", label: "Star" },
  { slug: "crescent-moon", label: "Moon" },
  { slug: "sun", label: "Sun" },
  { slug: "fire", label: "Fire" },
  { slug: "rainbow", label: "Rainbow" },
];

export function stickerSrc(slug: string): string {
  return `/stickers/${slug}.svg`;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    sticker: {
      insertSticker: (attrs: {
        src: string;
        label: string;
        x: number;
        y: number;
      }) => ReturnType;
    };
  }
}

export const Sticker = Node.create({
  name: "sticker",
  group: "block",
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      src: {
        default: "",
        parseHTML: (el) => (el as HTMLElement).getAttribute("data-src") ?? "",
        renderHTML: (attrs) => ({ "data-src": attrs.src as string }),
      },
      label: {
        default: "",
        parseHTML: (el) => (el as HTMLElement).getAttribute("data-label") ?? "",
        renderHTML: (attrs) => ({ "data-label": attrs.label as string }),
      },
      x: {
        default: 40,
        parseHTML: (el) => Number((el as HTMLElement).getAttribute("data-x")) || 40,
        renderHTML: (attrs) => ({ "data-x": String(attrs.x) }),
      },
      y: {
        default: 40,
        parseHTML: (el) => Number((el as HTMLElement).getAttribute("data-y")) || 40,
        renderHTML: (attrs) => ({ "data-y": String(attrs.y) }),
      },
      z: {
        default: 1,
        parseHTML: (el) =>
          (el as HTMLElement).getAttribute("data-z") === "0" ? 0 : 1,
        renderHTML: (attrs) => ({ "data-z": String(attrs.z) }),
      },
      size: {
        default: 72,
        parseHTML: (el) =>
          Number((el as HTMLElement).getAttribute("data-size")) || 72,
        renderHTML: (attrs) => ({ "data-size": String(attrs.size) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-sticker]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes({ "data-sticker": "" }, HTMLAttributes)];
  },

  addCommands() {
    return {
      insertSticker:
        (attrs) =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs: { z: 1, size: 72, ...attrs },
          });
        },
    };
  },

  addNodeView() {
    return ({ node, editor: ed, getPos }) => {
      const dom = document.createElement("div");
      dom.className = "entry-sticker";
      dom.setAttribute("data-sticker", "");
      dom.contentEditable = "false";

      const img = document.createElement("img");
      img.draggable = false;
      img.alt = node.attrs.label as string;
      img.src = node.attrs.src as string;

      dom.appendChild(img);

      const apply = (n: typeof node): void => {
        dom.style.left = `${n.attrs.x}px`;
        dom.style.top = `${n.attrs.y}px`;
        dom.style.width = `${n.attrs.size}px`;
        dom.style.height = `${n.attrs.size}px`;
        dom.classList.toggle("front", n.attrs.z !== 0);
        dom.classList.toggle("back", n.attrs.z === 0);
        img.alt = n.attrs.label as string;
        if (img.src !== (n.attrs.src as string)) img.src = n.attrs.src as string;
      };
      apply(node);

      const setPos = (x: number, y: number): void => {
        dom.style.left = `${x}px`;
        dom.style.top = `${y}px`;
      };

      const commit = (x: number, y: number): void => {
        const pos = typeof getPos === "function" ? getPos() : null;
        if (pos === null || pos === undefined) return;
        const current = ed.state.doc.nodeAt(pos) ?? node;
        ed.view.dispatch(
          ed.view.state.tr.setNodeMarkup(pos, undefined, {
            ...current.attrs,
            x: Math.round(x),
            y: Math.round(y),
          }),
        );
      };

      const onPointerDown = (event: PointerEvent): void => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        const startX = event.clientX;
        const startY = event.clientY;
        const origX = node.attrs.x as number;
        const origY = node.attrs.y as number;
        dom.classList.add("dragging");
        const onMove = (ev: PointerEvent): void => {
          setPos(origX + ev.clientX - startX, origY + ev.clientY - startY);
        };
        const onUp = (ev: PointerEvent): void => {
          document.removeEventListener("pointermove", onMove);
          document.removeEventListener("pointerup", onUp);
          dom.classList.remove("dragging");
          commit(origX + ev.clientX - startX, origY + ev.clientY - startY);
        };
        document.addEventListener("pointermove", onMove);
        document.addEventListener("pointerup", onUp);
      };
      dom.addEventListener("pointerdown", onPointerDown);

      return {
        dom,
        update(updated) {
          if (updated.type.name !== "sticker") return false;
          node = updated;
          apply(updated);
          return true;
        },
      };
    };
  },
});

/* --- sticker picker popover ---------------------------------------------------- */

let pickerEl: HTMLDivElement | null = null;
let pickerGetEditor: (() => Editor | null) | null = null;

export function installStickerPicker(getEditor: () => Editor | null): void {
  pickerGetEditor = getEditor;

  pickerEl = document.createElement("div");
  pickerEl.id = "sticker-popover";
  pickerEl.hidden = true;
  const grid = document.createElement("div");
  grid.id = "sticker-grid";
  for (const s of STICKERS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sticker-choice";
    b.title = s.label;
    const img = document.createElement("img");
    img.src = stickerSrc(s.slug);
    img.alt = s.label;
    img.draggable = false;
    b.appendChild(img);
    b.addEventListener("click", () => {
      const editor = pickerGetEditor?.() ?? null;
      if (editor) {
        editor
          .chain()
          .focus()
          .insertSticker({
            src: stickerSrc(s.slug),
            label: s.label,
            x: 48 + Math.round(Math.random() * 160),
            y: 48 + Math.round(Math.random() * 120),
          })
          .run();
      }
      closeStickerPicker();
    });
    grid.appendChild(b);
  }
  pickerEl.appendChild(grid);
  document.body.appendChild(pickerEl);

  document.addEventListener("mousedown", (event) => {
    if (pickerEl && !pickerEl.hidden) {
      const target = event.target as HTMLElement;
      if (!pickerEl.contains(target) && target.dataset.tool !== "sticker") {
        closeStickerPicker();
      }
    }
  });
}

export function toggleStickerPicker(): void {
  if (!pickerEl) return;
  if (!pickerEl.hidden) {
    closeStickerPicker();
    return;
  }
  const anchor = document.querySelector<HTMLElement>('.tool-btn[data-tool="sticker"]');
  const rect = anchor?.getBoundingClientRect();
  pickerEl.style.left = `${Math.max(8, (rect?.left ?? 200) - 40)}px`;
  pickerEl.style.top = `${(rect?.bottom ?? 60) + 6}px`;
  pickerEl.hidden = false;
}

export function closeStickerPicker(): void {
  if (pickerEl) pickerEl.hidden = true;
}
