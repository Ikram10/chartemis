/**
 * Tag and category descriptions are the playbook's text. Read-only tables show its star marks as
 * words (no gold glyph in a table) and drop inline-code backticks. The stored text is unchanged.
 */
export const plainText = (text: string) =>
  text
    .replace(/⭐\s*(\d)/g, "star $1")
    .replace(/⭐/g, "star")
    .replace(/`([^`]*)`/g, "$1");
