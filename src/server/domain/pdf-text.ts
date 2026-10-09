/** Standard PDF fonts draw WinAnsi; keep printable ASCII + Latin-1, flatten whitespace controls, replace the rest with "?" (one per code point). */
export function sanitizePdfText(s: string): string {
  let out = "";
  for (const ch of s.replace(/\r\n?/g, "\n")) {
    const c = ch.codePointAt(0)!;
    if (ch === "\n" || (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff)) out += ch;
    else if (ch === "\t") out += " ";
    else if (c >= 0x80 && c < 0xa0 || c < 0x20 || c === 0x7f) continue;
    else out += "?";
  }
  return out;
}
