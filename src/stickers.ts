import { mergeAttributes, Node, type Editor } from "@tiptap/core";

export interface StickerDef {
  slug: string;
  label: string;
}

export interface StickerPack {
  id: string;
  label: string;
  stickers: StickerDef[];
}

const COZY: [string, string][] = [
  ["maple-leaf", "Maple leaf"],
  ["fallen-leaf", "Fallen leaf"],
  ["four-leaf-clover", "Clover"],
  ["brown-mushroom", "Mushroom"],
  ["hot-beverage", "Coffee"],
  ["bubble-tea", "Bubble tea"],
  ["teacup-without-handle", "Tea"],
  ["books", "Books"],
  ["candle", "Candle"],
  ["cat-face", "Cat"],
  ["teddy-bear", "Teddy bear"],
  ["snail", "Snail"],
  ["butterfly", "Butterfly"],
  ["house", "House"],
  ["red-heart", "Heart"],
  ["star", "Star"],
  ["crescent-moon", "Moon"],
  ["sun", "Sun"],
  ["fire", "Fire"],
  ["rainbow", "Rainbow"],
  ["hibiscus", "Hibiscus"],
  ["sunflower", "Sunflower"],
  ["potted-plant", "Plant"],
  ["evergreen-tree", "Tree"],
];

const PEEPS: [string, string][] = [
  ["ava", "Ava"],
  ["bella", "Bella"],
  ["chloe", "Chloe"],
  ["felix", "Felix"],
  ["ginger", "Ginger"],
  ["jack", "Jack"],
  ["luna", "Luna"],
  ["max", "Max"],
  ["mia", "Mia"],
  ["noah", "Noah"],
  ["oliver", "Oliver"],
  ["sophie", "Sophie"],
];

const SMILEYS: [string, string][] = [
  ["beam", "Beam"],
  ["cheerful", "Cheerful"],
  ["cute", "Cute"],
  ["determined", "Determined"],
  ["excited", "Excited"],
  ["happy", "Happy"],
  ["joyful", "Joyful"],
  ["loving", "Loving"],
  ["relaxed", "Relaxed"],
  ["smiling", "Smiling"],
  ["wow", "Wow"],
  ["wink", "Wink"],
];

export const STICKER_PACKS: StickerPack[] = [
  {
    id: "fluent-3d",
    label: "Cozy 3D",
    stickers: COZY.map(([slug, label]) => ({ slug, label })),
  },
  {
    id: "openmoji",
    label: "Hand-drawn",
    stickers: COZY.map(([slug, label]) => ({ slug, label })),
  },
  {
    id: "smileys",
    label: "Smileys",
    stickers: SMILEYS.map(([slug, label]) => ({ slug, label })),
  },
  {
    id: "peeps",
    label: "Peeps",
    stickers: PEEPS.map(([slug, label]) => ({ slug, label })),
  },
];

export function stickerSrc(pack: string, slug: string): string {
  return `/stickers/${pack}/${slug}.svg`;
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
            attrs: { size: 72, ...attrs },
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
        img.alt = n.attrs.label as string;
        if (img.src !== (n.attrs.src as string)) img.src = n.attrs.src as string;
      };
      apply(node);

      const setPos = (x: number, y: number): void => {
        dom.style.left = `${x}px`;
        dom.style.top = `${y}px`;
      };

      const commit = (pos: number | null, x: number, y: number): void => {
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
        const posAtDown = typeof getPos === "function" ? getPos() : null;
        const startX = event.clientX;
        const startY = event.clientY;
        const origX = node.attrs.x as number;
        const origY = node.attrs.y as number;
        dom.classList.add("dragging");
        let raf = 0;
        let lastEv: PointerEvent | null = null;
        const applyMove = (): void => {
          raf = 0;
          if (!lastEv) return;
          setPos(origX + lastEv.clientX - startX, origY + lastEv.clientY - startY);
        };
        const onMove = (ev: PointerEvent): void => {
          lastEv = ev;
          if (!raf) raf = requestAnimationFrame(applyMove);
        };
        const onUp = (ev: PointerEvent): void => {
          if (raf) cancelAnimationFrame(raf);
          document.removeEventListener("pointermove", onMove);
          document.removeEventListener("pointerup", onUp);
          dom.classList.remove("dragging");
          commit(posAtDown, origX + ev.clientX - startX, origY + ev.clientY - startY);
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
let pickerGridEl: HTMLDivElement | null = null;
let pickerTabsEl: HTMLDivElement | null = null;
let activePack = STICKER_PACKS[0].id;
let pickerGetEditor: (() => Editor | null) | null = null;

export function installStickerPicker(getEditor: () => Editor | null): void {
  pickerGetEditor = getEditor;
}

/** Built on first open: the grid is 24 images across four packs, no reason to
 * decode any of them for a journal that may never place a sticker. */
function buildPicker(): void {
  if (pickerEl) return;

  pickerEl = document.createElement("div");
  pickerEl.id = "sticker-popover";
  pickerEl.hidden = true;

  pickerTabsEl = document.createElement("div");
  pickerTabsEl.id = "sticker-tabs";
  for (const pack of STICKER_PACKS) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "sticker-tab" + (pack.id === activePack ? " active" : "");
    tab.textContent = pack.label;
    tab.addEventListener("click", () => {
      activePack = pack.id;
      if (pickerTabsEl) {
        pickerTabsEl.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
      }
      tab.classList.add("active");
      renderPickerGrid();
    });
    pickerTabsEl.appendChild(tab);
  }

  pickerGridEl = document.createElement("div");
  pickerGridEl.id = "sticker-grid";

  pickerEl.appendChild(pickerTabsEl);
  pickerEl.appendChild(pickerGridEl);
  document.body.appendChild(pickerEl);
  renderPickerGrid();

  document.addEventListener("mousedown", (event) => {
    if (pickerEl && !pickerEl.hidden) {
      const target = event.target as HTMLElement;
      if (!pickerEl.contains(target) && target.dataset.tool !== "sticker") {
        closeStickerPicker();
      }
    }
  });
}

function renderPickerGrid(): void {
  if (!pickerGridEl) return;
  pickerGridEl.textContent = "";
  const pack = STICKER_PACKS.find((p) => p.id === activePack) ?? STICKER_PACKS[0];
  for (const s of pack.stickers) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sticker-choice";
    b.title = `${s.label} (${pack.label})`;
    const img = document.createElement("img");
    img.src = stickerSrc(pack.id, s.slug);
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
            src: stickerSrc(pack.id, s.slug),
            label: s.label,
            x: 48 + Math.round(Math.random() * 160),
            y: 48 + Math.round(Math.random() * 120),
          })
          .run();
      }
      closeStickerPicker();
    });
    pickerGridEl.appendChild(b);
  }
}

export function toggleStickerPicker(): void {
  buildPicker();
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
