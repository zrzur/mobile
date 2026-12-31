/**
 * A message as one plain line for a list's preview (Messages, notifications):
 * the words without their markdown, so "### 🪶 Feathers" reads "🪶 Feathers".
 * Spoilers stay hidden; a link keeps its text; lines join with a space.
 */
export function previewLine(text: string): string {
  return (
    text
      // code blocks: their inside, without the fences and language
      .replace(/```[^\n]*\n?([\s\S]*?)```/g, "$1")
      // spoilers stay secret in a preview
      .replace(/\|\|[\s\S]+?\|\|/g, "•••")
      .split("\n")
      .map((line) =>
        line
          // headings, quotes, list marks, subtext (-#)
          .replace(/^\s*(?:#{1,6}\s+|-#\s+|>+\s?|[-*+]\s+|\d+\.\s+)/, "")
          // [text](url) → text
          .replace(/\[([^\]]+)\]\((?:[^)\s]+)\)/g, "$1")
          // bold, italic, strike, inline code marks
          .replace(/(\*\*|__|~~)(.+?)\1/g, "$2")
          .replace(/(^|[^\w*])\*(?!\s)([^*\n]+?)\*(?!\w)/g, "$1$2")
          .replace(/(^|[^\w_])_(?!\s)([^_\n]+?)_(?!\w)/g, "$1$2")
          .replace(/`([^`]+)`/g, "$1")
          .trim(),
      )
      .filter(Boolean)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim()
  );
}
