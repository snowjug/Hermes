// The render's source hash (render-node.mjs sourceHash) must not change when ANOTHER episode registers its theme in engine/palette.ts, a file every
// plate imports: that used to abort a render in flight ("sources changed during the render") and restart it from scratch. Only the text outside the
// THEMES literal plus the blocks of this episode's theme and of the fallback theme `signal` count. If the file does not look as expected, or this
// episode's theme block cannot be found in it, the raw text is returned (the old behaviour: when in doubt, any change counts).
export function hashablePalette(text, theme) {
  const start = text.indexOf('const THEMES = {');
  const end = start < 0 ? -1 : text.indexOf('} as const;', start);
  if (start < 0 || end < 0) return text;
  const body = text.slice(start, end);
  const blocks = [...body.matchAll(/^ {2}([a-z][a-z0-9]*): \{\n[\s\S]*?^ {2}\},?$/gm)];
  const known = blocks.some((m) => m[1] === theme);
  if (!known && /^[a-z][a-z0-9]*$/.test(theme ?? '') && new RegExp(`^\\s*${theme}\\s*:`, 'm').test(body)) return text; // defined in a layout this rule does not understand
  const wanted = known ? theme : 'signal'; // palette.ts itself falls back to `signal` for an unknown theme
  if (!blocks.some((m) => m[1] === wanted)) return text;
  const keep = new Set([wanted, 'signal']);
  return text.slice(0, start) + blocks.filter((m) => keep.has(m[1])).map((m) => m[0]).join('\n') + text.slice(end);
}
