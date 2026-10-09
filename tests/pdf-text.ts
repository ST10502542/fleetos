import { inflateSync } from "node:zlib";

/**
 * Inflated content streams of a pdfkit PDF. pdfkit writes `stream\n<deflate>\nendstream`, so the delimiter
 * is strictly LF: a lazy `\r?` would swallow a deflate payload that happens to end in 0x0D and corrupt it.
 * Streams that are not deflate data (none expected) are skipped.
 */
export function pdfStreams(buf: Buffer): string[] {
  const out: string[] = [];
  for (const m of buf.toString("latin1").matchAll(/stream\n([\s\S]*?)\nendstream/g)) {
    try {
      out.push(inflateSync(Buffer.from(m[1], "latin1")).toString("latin1"));
    } catch {
      /* not deflate */
    }
  }
  return out;
}

/** Text shown by Tj/TJ operators (pdfkit standard fonts write hex strings). */
export function pdfText(buf: Buffer): string {
  const out: string[] = [];
  for (const s of pdfStreams(buf)) {
    for (const op of s.matchAll(/\[([^\]]*)\]\s*TJ|<([0-9a-fA-F]*)>\s*Tj/g)) {
      const hexes = op[1] !== undefined ? [...op[1].matchAll(/<([0-9a-fA-F]*)>/g)].map((h) => h[1]) : [op[2]];
      out.push(hexes.map((h) => Buffer.from(h, "hex").toString("latin1")).join(""));
    }
  }
  return out.join("\n");
}
