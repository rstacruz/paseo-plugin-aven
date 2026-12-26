export const MAX_MARKDOWN_DEPTH = 8;

export type InlineToken =
  | { kind: "text"; text: string }
  | { kind: "code"; text: string }
  | { kind: "bold"; children: InlineToken[] }
  | { kind: "italic"; children: InlineToken[] }
  | { kind: "strike"; children: InlineToken[] }
  | { kind: "link"; url: string | null; image: boolean; children: InlineToken[] };

export interface MarkdownListItem {
  marker: string;
  depth: number;
  text: string;
}

export type MarkdownBlock =
  | { kind: "heading"; level: number; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "code"; text: string }
  | { kind: "quote"; blocks: MarkdownBlock[] }
  | { kind: "list"; kindOfList: "bullet" | "ordered"; items: MarkdownListItem[] }
  | { kind: "rule" };

const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;
const BULLET = /^(\s*)([-+*])\s+(.*)$/;
const ORDERED = /^(\s*)(\d{1,9})[.)]\s+(.*)$/;
const TASK_PREFIX = /^\[([ xX])\]\s+/;

/** Only http(s) and mailto links may leave the app; everything else renders as text. */
export function safeMarkdownUrl(raw: string) {
  const value = raw.trim().replace(/^<|>$/g, "");
  if (value.length === 0 || /[\u0000-\u001f\u007f\s]/.test(value)) return null;
  const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(value)?.[1]?.toLowerCase();
  if (scheme === "http" || scheme === "https") {
    try {
      const parsed = new URL(value);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    } catch {
      return null;
    }
    return value;
  }
  if (scheme === "mailto") return /^mailto:[^\s@]+@[^\s@]+$/i.test(value) ? value : null;
  return null;
}

function findClosing(source: string, start: number, marker: string) {
  let index = start;
  while (index < source.length) {
    if (source[index] === "\\") {
      index += 2;
      continue;
    }
    if (source.startsWith(marker, index)) return index;
    index += 1;
  }
  return -1;
}

function findLinkEnd(source: string, start: number) {
  let depth = 1;
  let index = start;
  while (index < source.length) {
    const char = source[index];
    if (char === "\\") {
      index += 2;
      continue;
    }
    if (char === "[") depth += 1;
    if (char === "]") {
      depth -= 1;
      if (depth === 0) return index;
    }
    index += 1;
  }
  return -1;
}

interface LinkMatch {
  label: string;
  rawUrl: string;
  next: number;
}

function parseLinkSyntax(source: string, start: number, image: boolean): LinkMatch | null {
  const labelStart = start + (image ? 2 : 1);
  const labelEnd = findLinkEnd(source, labelStart);
  if (labelEnd < 0 || source[labelEnd + 1] !== "(") return null;
  let close = labelEnd + 2;
  let parens = 1;
  while (close < source.length) {
    const char = source[close];
    if (char === "\\") {
      close += 2;
      continue;
    }
    if (char === "(") parens += 1;
    if (char === ")") {
      parens -= 1;
      if (parens === 0) break;
    }
    close += 1;
  }
  if (parens !== 0) return null;
  const destination = source.slice(labelEnd + 2, close).trim();
  const rawUrl = destination.replace(/\s+["'(][\s\S]*$/, "").trim();
  return {
    label: source.slice(labelStart, labelEnd),
    rawUrl,
    next: close + 1,
  };
}

/** Parses Markdown inline spans into a small token tree; raw HTML stays text. */
export function parseInline(source: string, depth = 0): InlineToken[] {
  if (depth >= MAX_MARKDOWN_DEPTH) return [{ kind: "text", text: source }];
  const tokens: InlineToken[] = [];
  let text = "";
  const flush = () => {
    if (text.length === 0) return;
    tokens.push({ kind: "text", text });
    text = "";
  };
  let index = 0;
  while (index < source.length) {
    const char = source[index] ?? "";
    if (char === "\\" && index + 1 < source.length) {
      text += source[index + 1];
      index += 2;
      continue;
    }
    if (char === "`") {
      let ticks = 0;
      while (source[index + ticks] === "`") ticks += 1;
      const fence = "`".repeat(ticks);
      const end = source.indexOf(fence, index + ticks);
      if (end >= 0) {
        flush();
        tokens.push({ kind: "code", text: source.slice(index + ticks, end).trim() });
        index = end + ticks;
        continue;
      }
      text += fence;
      index += ticks;
      continue;
    }
    if (char === "!" && source[index + 1] === "[") {
      const link = parseLinkSyntax(source, index, true);
      if (link !== null) {
        flush();
        const alt = link.label.trim();
        tokens.push({
          kind: "link",
          url: safeMarkdownUrl(link.rawUrl),
          image: true,
          children: [{ kind: "text", text: `image: ${alt.length > 0 ? alt : "untitled"}` }],
        });
        index = link.next;
        continue;
      }
    }
    if (char === "[") {
      const link = parseLinkSyntax(source, index, false);
      if (link !== null) {
        flush();
        tokens.push({
          kind: "link",
          url: safeMarkdownUrl(link.rawUrl),
          image: false,
          children: parseInline(link.label, depth + 1),
        });
        index = link.next;
        continue;
      }
    }
    const pair = char + char;
    if ((char === "*" || char === "_" || char === "~") && source[index + 1] === char) {
      const marker = char === "~" ? "~~" : pair;
      const end = findClosing(source, index + 2, marker);
      if (end > index + 2) {
        flush();
        const inner = source.slice(index + 2, end);
        const kind = char === "~" ? "strike" : "bold";
        tokens.push({ kind, children: parseInline(inner, depth + 1) });
        index = end + marker.length;
        continue;
      }
    }
    if (char === "*" || char === "_") {
      const end = findClosing(source, index + 1, char);
      if (end > index + 1) {
        flush();
        tokens.push({
          kind: "italic",
          children: parseInline(source.slice(index + 1, end), depth + 1),
        });
        index = end + 1;
        continue;
      }
    }
    text += char;
    index += 1;
  }
  flush();
  return tokens;
}

function listItemOf(line: string) {
  const bullet = BULLET.exec(line);
  if (bullet !== null) {
    const indent = (bullet[1] ?? "").replace(/\t/g, "  ").length;
    let text = bullet[3] ?? "";
    let marker = "•";
    const task = TASK_PREFIX.exec(text);
    if (task !== null) {
      marker = task[1] === " " ? "☐" : "☑";
      text = text.slice(task[0].length);
    }
    return { kindOfList: "bullet" as const, item: { marker, depth: Math.min(4, Math.floor(indent / 2)), text } };
  }
  const ordered = ORDERED.exec(line);
  if (ordered !== null) {
    const indent = (ordered[1] ?? "").replace(/\t/g, "  ").length;
    return {
      kindOfList: "ordered" as const,
      item: { marker: `${ordered[2]}.`, depth: Math.min(4, Math.floor(indent / 2)), text: ordered[3] ?? "" },
    };
  }
  return null;
}

function isFenceClose(line: string, fence: string) {
  const trimmed = line.trim();
  return trimmed.startsWith(fence[0].repeat(fence.length)) && /^[`~]+$/.test(trimmed);
}

/** Parses Markdown into headings, paragraphs, lists, quotes, fences and rules. */
export function parseMarkdown(source: string, depth = 0): MarkdownBlock[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  let list: { kindOfList: "bullet" | "ordered"; items: MarkdownListItem[] } | null = null;

  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    blocks.push({ kind: "paragraph", text: paragraph.join("\n") });
    paragraph = [];
  };
  const flushList = () => {
    if (list === null) return;
    blocks.push({ kind: "list", ...list });
    list = null;
  };
  const flush = () => {
    flushParagraph();
    flushList();
  };

  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? "";
    const fence = FENCE.exec(line);
    if (fence !== null) {
      flush();
      const marker = fence[1] ?? "```";
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !isFenceClose(lines[index] ?? "", marker)) {
        code.push(lines[index] ?? "");
        index += 1;
      }
      index += 1;
      blocks.push({ kind: "code", text: code.join("\n") });
      continue;
    }
    if (line.trim().length === 0) {
      flush();
      index += 1;
      continue;
    }
    if (RULE.test(line)) {
      flush();
      blocks.push({ kind: "rule" });
      index += 1;
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading !== null) {
      flush();
      blocks.push({ kind: "heading", level: heading[1]?.length ?? 1, text: (heading[2] ?? "").trim() });
      index += 1;
      continue;
    }
    if (QUOTE.test(line)) {
      flush();
      const quoteLines: string[] = [];
      while (index < lines.length) {
        const match = QUOTE.exec(lines[index] ?? "");
        if (match === null) break;
        quoteLines.push(match[1] ?? "");
        index += 1;
      }
      const text = quoteLines.join("\n");
      blocks.push(
        depth >= MAX_MARKDOWN_DEPTH
          ? { kind: "paragraph", text }
          : { kind: "quote", blocks: parseMarkdown(text, depth + 1) },
      );
      continue;
    }
    const listLine = listItemOf(line);
    if (listLine !== null) {
      flushParagraph();
      if (list === null) list = { kindOfList: listLine.kindOfList, items: [] };
      if (list.kindOfList !== listLine.kindOfList) {
        flushList();
        list = { kindOfList: listLine.kindOfList, items: [] };
      }
      list.items.push(listLine.item);
      index += 1;
      continue;
    }
    flushList();
    paragraph.push(line.trim());
    index += 1;
  }
  flush();
  return blocks;
}
