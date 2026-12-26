import type { Node as PMNode } from "@tiptap/pm/model";

const TEXT_BLOCKS = new Set(["paragraph", "heading"]);

/** True when a day holds anything worth keeping: text, or a block of any
 * other type (image, canvas, list, table, sticker sheet placement). Reads the
 * ProseMirror document directly so it costs no serialization on each
 * keystroke. */
export function docHasContent(doc: PMNode): boolean {
  if (doc.childCount === 0) return false;
  let found = false;
  doc.forEach((node) => {
    if (found) return;
    if (TEXT_BLOCKS.has(node.type.name)) {
      found = node.content.size > 0 || !!node.attrs.freeformPos;
    } else {
      found = true;
    }
  });
  return found;
}
