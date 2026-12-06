/** Cada etiqueta de loot tem a sua gema, sempre da mesma cor: o matiz sai do texto. */
export function gemHue(text: string): string {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return String(h);
}
