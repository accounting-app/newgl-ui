// Note text is written in a small rich-text box (bold, italic, underline, numbered and bullet lists)
// and kept as HTML. Before it is saved or shown it is cleaned here: only these tags survive, with no
// attributes at all, and a stray "<" becomes plain text. That keeps pasted or hand-edited markup
// (scripts, event handlers, links, styles) out.

const ALLOWED_TAGS = new Set(["b", "strong", "i", "em", "u", "ol", "ul", "li", "br", "p", "div"]);
// Tags whose whole content is dropped, not just the tag.
const DROP_WITH_CONTENT = /<(script|style|iframe|object|embed|template)\b[\s\S]*?<\/\1\s*>/gi;

export function sanitizeNoteHtml(html: string): string {
  const withoutBlocks = html.replace(DROP_WITH_CONTENT, "");
  return withoutBlocks
    .split(/(<\/?[a-zA-Z][^>]*>)/)
    .map((part, index) => {
      // With a capture group, split puts the tags at the odd positions.
      if (index % 2 === 1) {
        const match = /^<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)/.exec(part);
        if (!match || !ALLOWED_TAGS.has(match[2].toLowerCase())) return "";
        const name = match[2].toLowerCase();
        return match[1] ? `</${name}>` : name === "br" ? "<br>" : `<${name}>`;
      }
      // Text between tags: a lone "<" or ">" can't start a tag, so it is shown as text.
      return part.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    })
    .join("");
}

/** True when the note has some visible text (not just empty tags and spaces). */
export function noteHasText(html: string): boolean {
  return (
    html
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/g, " ")
      .trim() !== ""
  );
}

/** Plain text (an older note) as HTML: escaped, with line breaks kept. */
export function plainTextToHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r?\n/g, "<br>");
}
