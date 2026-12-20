// The render's source hash (render-node.mjs sourceHash) must not change when ANOTHER episode registers its theme in engine/palette.ts, a file every
// plate imports: that used to abort a render in flight ("sources changed during the render") and restart it from scratch. Only the text outside the
// THEMES literal plus the blocks of this episode's theme and of the fallback theme `signal` count. If the file does not look as expected the raw text
// is returned (the old behaviour).
export function hashablePalette(text, theme) {
  const start = text.indexOf('const THEMES = {');
  const end = start < 0 ? -1 : text.indexOf('} as const;', start);
  if (start < 0 || end < 0) return text;
  const keep = new Set([theme, 'signal']);
  const blocks = [...text.slice(start, end).matchAll(/^ {2}([a-z][a-z0-9]*): \{\n[\s\S]*?^ {2}\},?$/gm)];
  return text.slice(0, start) + blocks.filter((m) => keep.has(m[1])).map((m) => m[0]).join('\n') + text.slice(end);
}
