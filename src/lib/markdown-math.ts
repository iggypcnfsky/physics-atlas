export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3 | 4; text: string }
  | { type: "paragraph"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[]; start: number }
  | { type: "blockquote"; lines: string[] }
  | { type: "code"; lang: string; code: string }
  | { type: "math"; math: string }
  | { type: "hr" };

export type InlineToken =
  | { type: "text"; value: string }
  | { type: "math"; value: string }
  | { type: "code"; value: string }
  | { type: "bold"; value: string }
  | { type: "italic"; value: string };

const HEADING_RE = /^(#{1,4})\s+(.+)$/;
const UL_ITEM_RE = /^\s*[-*•]\s+(.+)$/;
const OL_ITEM_RE = /^\s*(\d+)[.)]\s+(.+)$/;
const HR_RE = /^\s*(?:-{3,}|\*{3,})\s*$/;
const BLOCKQUOTE_RE = /^>\s?(.*)$/;
const CODE_FENCE_RE = /^```([\w-]*)\s*$/;

/**
 * Parses Markdown + LaTeX display blocks (`$$...$$`, `\[...\]`, fenced code,
 * headings, lists, blockquotes, rules, paragraphs), safely handling unclosed
 * blocks mid-stream.
 */
export function parseMarkdownBlocks(input: string): MarkdownBlock[] {
  const lines = input.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    const fenceMatch = trimmed.match(CODE_FENCE_RE);
    if (fenceMatch) {
      const lang = fenceMatch[1] ?? "";
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: "code", lang, code: codeLines.join("\n") });
      continue;
    }

    // Display math (single-line $$...$$ / \[...\] or multi-line)
    if (trimmed.startsWith("$$") || trimmed.startsWith("\\[")) {
      const isDollar = trimmed.startsWith("$$");
      const openLen = 2;
      const closeDelim = isDollar ? "$$" : "\\]";

      if (trimmed.length > openLen && trimmed.endsWith(closeDelim)) {
        const inner = trimmed.slice(openLen, -closeDelim.length).trim();
        blocks.push({ type: "math", math: inner });
        i++;
        continue;
      }

      const firstRest = trimmed.slice(openLen);
      const mathLines: string[] = firstRest ? [firstRest] : [];
      i++;
      while (i < lines.length) {
        const nextLine = lines[i];
        const endPos = nextLine.indexOf(closeDelim);
        if (endPos !== -1) {
          const beforeEnd = nextLine.slice(0, endPos);
          if (beforeEnd) mathLines.push(beforeEnd);
          i++;
          break;
        }
        mathLines.push(nextLine);
        i++;
      }
      const joined = mathLines.join("\n").trim();
      if (joined) {
        blocks.push({ type: "math", math: joined });
      }
      continue;
    }

    // Horizontal rule
    if (HR_RE.test(trimmed)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    // Heading
    const headingMatch = trimmed.match(HEADING_RE);
    if (headingMatch) {
      const level = Math.min(4, headingMatch[1].length) as 1 | 2 | 3 | 4;
      blocks.push({ type: "heading", level, text: headingMatch[2].trim() });
      i++;
      continue;
    }

    // Blockquote
    if (BLOCKQUOTE_RE.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length) {
        const m = lines[i].trim().match(BLOCKQUOTE_RE);
        if (!m) break;
        quoteLines.push(m[1]);
        i++;
      }
      blocks.push({ type: "blockquote", lines: quoteLines });
      continue;
    }

    // Unordered list
    if (UL_ITEM_RE.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(UL_ITEM_RE);
        if (!m) break;
        items.push(m[1].trim());
        i++;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    // Ordered list
    const firstOlMatch = line.match(OL_ITEM_RE);
    if (firstOlMatch) {
      const start = parseInt(firstOlMatch[1], 10) || 1;
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(OL_ITEM_RE);
        if (!m) break;
        items.push(m[2].trim());
        i++;
      }
      blocks.push({ type: "ol", items, start });
      continue;
    }

    // Paragraph (coalesce consecutive plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const curr = lines[i];
      const currTrim = curr.trim();
      if (
        !currTrim ||
        CODE_FENCE_RE.test(currTrim) ||
        currTrim.startsWith("$$") ||
        currTrim.startsWith("\\[") ||
        HR_RE.test(currTrim) ||
        HEADING_RE.test(currTrim) ||
        BLOCKQUOTE_RE.test(currTrim) ||
        UL_ITEM_RE.test(curr) ||
        OL_ITEM_RE.test(curr)
      ) {
        break;
      }
      paraLines.push(currTrim);
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: "paragraph", text: paraLines.join(" ") });
    }
  }

  return blocks;
}

const INLINE_MATH_SPLIT_RE = /(\$\$[^$\n]+?\$\$|\\\[[^\]\n]+?\\\]|\\\([\s\S]+?\\\)|\$[^$\n]+?\$)/g;
const INLINE_STYLE_RE = /(`[^`\n]+?`|\*\*[^*\n]+?\*\*|\*(?!\s)[^*\n]+?(?<!\s)\*)/g;

/**
 * Splits inline text into Math and Markdown tokens. Math runs are extracted
 * FIRST so underscores (`v_0`, `E_k`) and asterisks inside formulas are never
 * broken by Markdown emphasis rules.
 */
export function parseInlineMarkdownMath(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const mathParts = text.split(INLINE_MATH_SPLIT_RE);

  for (const part of mathParts) {
    if (!part) continue;

    if (
      (part.startsWith("$$") && part.endsWith("$$") && part.length > 4) ||
      (part.startsWith("\\[") && part.endsWith("\\]") && part.length > 4) ||
      (part.startsWith("\\(") && part.endsWith("\\)") && part.length > 4)
    ) {
      tokens.push({ type: "math", value: part.slice(2, -2).trim() });
      continue;
    }

    if (part.startsWith("$") && part.endsWith("$") && part.length > 2) {
      tokens.push({ type: "math", value: part.slice(1, -1).trim() });
      continue;
    }

    const styleParts = part.split(INLINE_STYLE_RE);
    for (const sp of styleParts) {
      if (!sp) continue;
      if (sp.startsWith("`") && sp.endsWith("`") && sp.length > 2) {
        tokens.push({ type: "code", value: sp.slice(1, -1) });
      } else if (sp.startsWith("**") && sp.endsWith("**") && sp.length > 4) {
        tokens.push({ type: "bold", value: sp.slice(2, -2) });
      } else if (sp.startsWith("*") && sp.endsWith("*") && sp.length > 2) {
        tokens.push({ type: "italic", value: sp.slice(1, -1) });
      } else {
        tokens.push({ type: "text", value: sp });
      }
    }
  }

  return tokens;
}
