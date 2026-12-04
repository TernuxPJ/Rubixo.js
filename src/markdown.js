/**
 * Rubika Markdown-to-Metadata parser with exact UTF-16 code-unit offsets.
 * Supports Bold, Italic, Mono, Pre, Underline, Strike, Spoiler, Quote, Links & Mentions.
 */

const MARKDOWN_RE =
  /(?:^(?:> ?[^\n]*\n?)+)|```([\s\S]*?)```|\*\*([^\n*]+?)\*\*|`([^\n`]+?)`|__([^\n_]+?)__|--([^\n-]+?)--|~~([^\n~]+?)~~|\|\|([^\n|]+?)\|\||\[([^\]]+?)\]\((\S+)\)/gm;

const MENTION_PREFIX_TYPES = {
  u: "User",
  g: "Group",
  c: "Channel",
  b: "Bot",
};

export class Markdown {
  /**
   * Parses Rubika-flavored Markdown into `{ text, metadata? }`.
   * JS strings are natively UTF-16, so `.length` matches Rubika UTF-16 offsets directly.
   */
  static toMetadata(input) {
    const text = String(input ?? "");
    const parts = [];
    let out = "";
    let lastIndex = 0;

    MARKDOWN_RE.lastIndex = 0;
    let match;
    while ((match = MARKDOWN_RE.exec(text)) !== null) {
      const full = match[0];
      out += text.slice(lastIndex, match.index);
      const fromIndex = out.length;

      if (full.startsWith(">")) {
        const innerRaw = full
          .split("\n")
          .map((l) => (l.startsWith("> ") ? l.slice(2) : l.startsWith(">") ? l.slice(1) : l))
          .join("\n");
        const nested = Markdown.toMetadata(innerRaw);
        out += nested.text;
        parts.push({ type: "Quote", from_index: fromIndex, length: nested.text.length });
        if (nested.metadata?.meta_data_parts) {
          for (const p of nested.metadata.meta_data_parts) {
            parts.push({ ...p, from_index: p.from_index + fromIndex });
          }
        }
      } else if (full.startsWith("```")) {
        const content = match[1] || "";
        out += content;
        parts.push({ type: "Pre", from_index: fromIndex, length: content.length });
      } else if (full.startsWith("**")) {
        const content = match[2] || "";
        out += content;
        parts.push({ type: "Bold", from_index: fromIndex, length: content.length });
      } else if (full.startsWith("`")) {
        const content = match[3] || "";
        out += content;
        parts.push({ type: "Mono", from_index: fromIndex, length: content.length });
      } else if (full.startsWith("__")) {
        const content = match[4] || "";
        out += content;
        parts.push({ type: "Italic", from_index: fromIndex, length: content.length });
      } else if (full.startsWith("--")) {
        const content = match[5] || "";
        out += content;
        parts.push({ type: "Underline", from_index: fromIndex, length: content.length });
      } else if (full.startsWith("~~")) {
        const content = match[6] || "";
        out += content;
        parts.push({ type: "Strike", from_index: fromIndex, length: content.length });
      } else if (full.startsWith("||")) {
        const content = match[7] || "";
        out += content;
        parts.push({ type: "Spoiler", from_index: fromIndex, length: content.length });
      } else if (full.startsWith("[")) {
        const label = match[8] || "";
        const target = match[9] || "";
        out += label;
        const mentionType = MENTION_PREFIX_TYPES[target[0]];
        if (mentionType && !target.includes("://")) {
          parts.push({
            type: "MentionText",
            from_index: fromIndex,
            length: label.length,
            mention_text_object_guid: target,
            mention_text_object_type: mentionType,
          });
        } else {
          parts.push({
            type: "Link",
            from_index: fromIndex,
            length: label.length,
            link_url: target,
          });
        }
      }

      lastIndex = match.index + full.length;
    }

    out += text.slice(lastIndex);
    const result = { text: out };
    if (parts.length) {
      result.metadata = { meta_data_parts: parts };
    }
    return result;
  }
}
