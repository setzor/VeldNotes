use std::fs::File;
use std::io::BufWriter;
use std::path::Path;

use printpdf::*;
use serde_json::Value;

use crate::entry;

const PAGE_WIDTH: Mm = Mm(210.0);
const PAGE_HEIGHT: Mm = Mm(297.0);
const MARGIN: Mm = Mm(20.0);
const BODY_SIZE: f32 = 11.0;
const LINE_HEIGHT_MM: f32 = 6.0;

/// A block of text extracted from a TipTap document, with enough style
/// information to render a reasonable PDF approximation.
#[derive(Debug, Clone)]
pub struct TextBlock {
    text: String,
    kind: BlockKind,
}

#[derive(Debug, Clone, PartialEq)]
pub enum BlockKind {
    Heading(usize),
    Paragraph,
    BulletItem,
    OrderedItem(usize),
    Quote,
    Code,
}

/// Walk a TipTap JSON document and extract a flat list of text blocks.
/// Formatting marks (bold/italic) are flattened into plain text for the PDF;
/// block-level structure (headings, lists, quotes) is preserved.
pub fn extract_blocks(content: &str) -> Vec<TextBlock> {
    let Ok(doc) = serde_json::from_str::<Value>(content) else {
        return vec![TextBlock {
            text: content.to_string(),
            kind: BlockKind::Paragraph,
        }];
    };
    let mut blocks = Vec::new();
    if let Some(children) = doc.get("content").and_then(|c| c.as_array()) {
        for child in children {
            walk_node(child, &mut blocks, None);
        }
    }
    blocks
}

fn walk_node(node: &Value, blocks: &mut Vec<TextBlock>, list_ctx: Option<(bool, usize)>) {
    let node_type = node.get("type").and_then(|t| t.as_str()).unwrap_or("");

    match node_type {
        "heading" => {
            let level = node
                .get("attrs")
                .and_then(|a| a.get("level"))
                .and_then(|l| l.as_u64())
                .unwrap_or(1) as usize;
            let text = extract_text(node);
            if !text.is_empty() {
                blocks.push(TextBlock {
                    text,
                    kind: BlockKind::Heading(level.min(3)),
                });
            }
        }
        "paragraph" => {
            let text = extract_text(node);
            if !text.trim().is_empty() {
                let kind = match list_ctx {
                    Some((true, idx)) => BlockKind::OrderedItem(idx),
                    Some((false, _)) => BlockKind::BulletItem,
                    None => BlockKind::Paragraph,
                };
                blocks.push(TextBlock { text, kind });
            }
        }
        "bulletList" => {
            if let Some(items) = node.get("content").and_then(|c| c.as_array()) {
                for item in items {
                    walk_node(item, blocks, Some((false, 0)));
                }
            }
        }
        "orderedList" => {
            if let Some(items) = node.get("content").and_then(|c| c.as_array()) {
                for (i, item) in items.iter().enumerate() {
                    walk_node(item, blocks, Some((true, i + 1)));
                }
            }
        }
        "listItem" => {
            if let Some(children) = node.get("content").and_then(|c| c.as_array()) {
                for child in children {
                    walk_node(child, blocks, list_ctx);
                }
            }
        }
        "blockquote" => {
            let text = extract_text(node);
            if !text.trim().is_empty() {
                blocks.push(TextBlock {
                    text,
                    kind: BlockKind::Quote,
                });
            }
        }
        "codeBlock" => {
            let text = extract_text(node);
            if !text.trim().is_empty() {
                blocks.push(TextBlock {
                    text,
                    kind: BlockKind::Code,
                });
            }
        }
        "horizontalRule" => {
            blocks.push(TextBlock {
                text: "―".repeat(40),
                kind: BlockKind::Paragraph,
            });
        }
        "image" => {
            let alt = node
                .get("attrs")
                .and_then(|a| a.get("alt"))
                .and_then(|a| a.as_str())
                .unwrap_or("image");
            blocks.push(TextBlock {
                text: format!("[image: {alt}]"),
                kind: BlockKind::Paragraph,
            });
        }
        "canvasBlock" => {
            blocks.push(TextBlock {
                text: "[canvas sketch]".to_string(),
                kind: BlockKind::Paragraph,
            });
        }
        "sticker" => {
            let text = extract_text(node);
            if !text.is_empty() {
                blocks.push(TextBlock {
                    text,
                    kind: BlockKind::Paragraph,
                });
            }
        }
        _ => {
            if let Some(children) = node.get("content").and_then(|c| c.as_array()) {
                for child in children {
                    walk_node(child, blocks, list_ctx);
                }
            }
        }
    }
}

/// Recursively extract plain text from a TipTap node, concatenating all
/// descendant text nodes. Inline marks (bold, italic, etc.) are flattened.
fn extract_text(node: &Value) -> String {
    let mut out = String::new();
    collect_text(node, &mut out);
    out
}

fn collect_text(node: &Value, out: &mut String) {
    if let Some(t) = node.get("type").and_then(|t| t.as_str()) {
        if t == "text" {
            if let Some(text) = node.get("text").and_then(|t| t.as_str()) {
                out.push_str(text);
            }
            return;
        }
        if t == "hardBreak" {
            out.push('\n');
            return;
        }
        if t == "sticker" {
            if let Some(emoji) = node
                .get("attrs")
                .and_then(|a| a.get("emoji"))
                .and_then(|e| e.as_str())
            {
                out.push_str(emoji);
            }
            return;
        }
    }
    if let Some(children) = node.get("content").and_then(|c| c.as_array()) {
        for child in children {
            collect_text(child, out);
        }
    }
}

/// Extract plain text from a TipTap JSON document for search indexing.
/// Returns the full text content with block boundaries as newlines.
pub fn extract_plain_text(content: &str) -> String {
    let blocks = extract_blocks(content);
    blocks
        .iter()
        .map(|b| b.text.as_str())
        .collect::<Vec<_>>()
        .join("\n")
}

/// Render a day's entry to a PDF file at the given path.
pub fn render_entry_pdf(
    content: &str,
    date: &chrono::NaiveDate,
    notebook_name: &str,
    out_path: &Path,
) -> Result<(), String> {
    let blocks = extract_blocks(content);

    let (doc, page, layer) = PdfDocument::new(
        &format!("{} — {}", notebook_name, date.format(entry::DATE_FORMAT)),
        PAGE_WIDTH,
        PAGE_HEIGHT,
        "Layer 1",
    );
    let font_regular = doc
        .add_builtin_font(BuiltinFont::Helvetica)
        .map_err(|e| e.to_string())?;
    let font_bold = doc
        .add_builtin_font(BuiltinFont::HelveticaBold)
        .map_err(|e| e.to_string())?;
    let font_mono = doc
        .add_builtin_font(BuiltinFont::Courier)
        .map_err(|e| e.to_string())?;

    let mut current_page = page;
    let mut current_layer = layer;
    let mut y: f32 = PAGE_HEIGHT.0 - MARGIN.0;

    let margin_pt = MARGIN.0 * 72.0 / 25.4;
    let page_width_pt = PAGE_WIDTH.0 * 72.0 / 25.4;
    let max_text_width = page_width_pt - 2.0 * margin_pt;

    // Header: notebook name + date
    {
        let l = doc.get_page(current_page).get_layer(current_layer);
        let header = format!("{} — {}", notebook_name, date.format("%B %d, %Y"));
        l.use_text(&header, 14.0, Mm(MARGIN.0), Mm(y), &font_bold);
        y -= 10.0;
        l.use_text(&"―".repeat(60), 8.0, Mm(MARGIN.0), Mm(y), &font_regular);
        y -= 8.0;
    }

    for block in &blocks {
        let (font, size, indent_mm, prefix): (&IndirectFontRef, f32, f32, String) = match &block.kind
        {
            BlockKind::Heading(1) => (&font_bold, 18.0, 0.0, String::new()),
            BlockKind::Heading(2) => (&font_bold, 15.0, 0.0, String::new()),
            BlockKind::Heading(_) => (&font_bold, 13.0, 0.0, String::new()),
            BlockKind::Paragraph => (&font_regular, BODY_SIZE, 0.0, String::new()),
            BlockKind::BulletItem => (&font_regular, BODY_SIZE, 6.0, "• ".to_string()),
            BlockKind::OrderedItem(n) => {
                (&font_regular, BODY_SIZE, 6.0, format!("{n}. "))
            }
            BlockKind::Quote => (&font_regular, BODY_SIZE, 8.0, "│ ".to_string()),
            BlockKind::Code => (&font_mono, 10.0, 4.0, String::new()),
        };

        let text = format!("{prefix}{}", block.text);
        let x_mm = MARGIN.0 + indent_mm;
        let available_width = max_text_width - (indent_mm * 72.0 / 25.4);

        let lines = wrap_text(&text, size, available_width);

        for line in lines {
            if y < MARGIN.0 + LINE_HEIGHT_MM {
                let (new_page, new_layer) = doc.add_page(PAGE_WIDTH, PAGE_HEIGHT, "Layer 1");
                current_page = new_page;
                current_layer = new_layer;
                y = PAGE_HEIGHT.0 - MARGIN.0;
            }
            let l = doc.get_page(current_page).get_layer(current_layer);
            l.use_text(&line, size, Mm(x_mm), Mm(y), font);
            y -= LINE_HEIGHT_MM;
        }

        match block.kind {
            BlockKind::Heading(_) => y -= 2.0,
            BlockKind::Paragraph | BlockKind::Quote | BlockKind::Code => y -= 1.0,
            _ => {}
        }
    }

    let file = File::create(out_path).map_err(|e| e.to_string())?;
    let mut writer = BufWriter::new(file);
    doc.save(&mut writer).map_err(|e| e.to_string())?;
    use std::io::Write;
    writer.flush().map_err(|e| e.to_string())?;
    Ok(())
}

/// Word-wrap text to fit within max_width points at the given font size.
/// Uses a rough estimate of 0.5 * font size per character for Helvetica.
fn wrap_text(text: &str, size: f32, max_width_pt: f32) -> Vec<String> {
    let mut lines = Vec::new();
    for raw_line in text.split('\n') {
        if raw_line.is_empty() {
            lines.push(String::new());
            continue;
        }
        let words: Vec<&str> = raw_line.split_whitespace().collect();
        if words.is_empty() {
            lines.push(String::new());
            continue;
        }
        let mut current = String::new();
        for word in words {
            let candidate = if current.is_empty() {
                word.to_string()
            } else {
                format!("{current} {word}")
            };
            let width = candidate.chars().count() as f32 * size * 0.5;
            if width > max_width_pt && !current.is_empty() {
                lines.push(current.clone());
                current = word.to_string();
            } else {
                current = candidate;
            }
        }
        if !current.is_empty() {
            lines.push(current);
        }
    }
    if lines.is_empty() {
        lines.push(String::new());
    }
    lines
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_text_from_simple_doc() {
        let json = r#"{
            "type": "doc",
            "content": [
                {"type": "paragraph", "content": [{"type": "text", "text": "Hello world"}]},
                {"type": "heading", "attrs": {"level": 1}, "content": [{"type": "text", "text": "Title"}]}
            ]
        }"#;
        let blocks = extract_blocks(json);
        assert_eq!(blocks.len(), 2);
        assert_eq!(blocks[0].text, "Hello world");
        assert_eq!(blocks[0].kind, BlockKind::Paragraph);
        assert_eq!(blocks[1].text, "Title");
        assert_eq!(blocks[1].kind, BlockKind::Heading(1));
    }

    #[test]
    fn extracts_from_bullet_list() {
        let json = r#"{
            "type": "doc",
            "content": [
                {
                    "type": "bulletList",
                    "content": [
                        {"type": "listItem", "content": [
                            {"type": "paragraph", "content": [{"type": "text", "text": "Item one"}]}
                        ]},
                        {"type": "listItem", "content": [
                            {"type": "paragraph", "content": [{"type": "text", "text": "Item two"}]}
                        ]}
                    ]
                }
            ]
        }"#;
        let blocks = extract_blocks(json);
        assert_eq!(blocks.len(), 2);
        assert_eq!(blocks[0].kind, BlockKind::BulletItem);
        assert_eq!(blocks[1].kind, BlockKind::BulletItem);
    }

    #[test]
    fn extracts_from_ordered_list() {
        let json = r#"{
            "type": "doc",
            "content": [
                {
                    "type": "orderedList",
                    "content": [
                        {"type": "listItem", "content": [
                            {"type": "paragraph", "content": [{"type": "text", "text": "First"}]}
                        ]},
                        {"type": "listItem", "content": [
                            {"type": "paragraph", "content": [{"type": "text", "text": "Second"}]}
                        ]}
                    ]
                }
            ]
        }"#;
        let blocks = extract_blocks(json);
        assert_eq!(blocks.len(), 2);
        assert_eq!(blocks[0].kind, BlockKind::OrderedItem(1));
        assert_eq!(blocks[1].kind, BlockKind::OrderedItem(2));
    }

    #[test]
    fn plain_text_joins_blocks_with_newlines() {
        let json = r#"{
            "type": "doc",
            "content": [
                {"type": "paragraph", "content": [{"type": "text", "text": "Line one"}]},
                {"type": "paragraph", "content": [{"type": "text", "text": "Line two"}]}
            ]
        }"#;
        let text = extract_plain_text(json);
        assert!(text.contains("Line one"));
        assert!(text.contains("Line two"));
    }

    #[test]
    fn handles_legacy_markdown_as_fallback() {
        let blocks = extract_blocks("# Just some markdown\nnot json");
        assert_eq!(blocks.len(), 1);
        assert!(blocks[0].text.contains("markdown"));
    }

    #[test]
    fn handles_empty_doc() {
        let blocks = extract_blocks(r#"{"type":"doc","content":[]}"#);
        assert!(blocks.is_empty());
    }

    #[test]
    fn extracts_blockquote() {
        let json = r#"{
            "type": "doc",
            "content": [
                {"type": "blockquote", "content": [
                    {"type": "paragraph", "content": [{"type": "text", "text": "A wise quote"}]}
                ]}
            ]
        }"#;
        let blocks = extract_blocks(json);
        assert_eq!(blocks.len(), 1);
        assert_eq!(blocks[0].kind, BlockKind::Quote);
    }

    #[test]
    fn wrap_text_breaks_long_lines() {
        let long = "word ".repeat(50);
        let lines = wrap_text(&long, 11.0, 200.0);
        assert!(lines.len() > 1);
    }
}
