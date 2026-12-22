// Reads a Word file (.docx) in the browser: title, standfirst and body text, nothing uploaded.
// A .docx is a zip of XML files; the text is in word/document.xml. The zip is read here and
// inflated with the browser's own DecompressionStream, so no library is needed.

export interface WordText {
  title: string;
  summary: string;
  /** Paragraphs separated by a blank line; headings stay as their own short paragraph (a subheading in print). */
  body: string;
  paragraphs: number;
  /** Pictures in the file: not imported (photos are added with their caption and credit). */
  pictures: number;
}

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

/** The bytes of one file inside the zip, or null. */
async function unzip(buf: ArrayBuffer, name: string): Promise<Uint8Array | null> {
  const v = new DataView(buf);
  // End of central directory: the last 22+ bytes, signature 0x06054b50
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--)
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) return null;
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  for (let k = 0; k < count && v.getUint32(p, true) === 0x02014b50; k++) {
    const method = v.getUint16(p + 10, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const extra = v.getUint16(p + 30, true);
    const comment = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const fname = dec.decode(new Uint8Array(buf, p + 46, nameLen));
    p += 46 + nameLen + extra + comment;
    if (fname !== name) continue;
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = new Uint8Array(buf, start, size);
    if (method === 0) return data;
    if (method !== 8) return null;
    const out = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(out).arrayBuffer());
  }
  return null;
}

/** How many pictures the file holds (word/media/...), from the zip's list of files. */
function pictureCount(buf: ArrayBuffer): number {
  const v = new DataView(buf);
  const dec = new TextDecoder();
  let n = 0;
  for (let i = 0; i + 46 < buf.byteLength; i++)
    if (v.getUint32(i, true) === 0x02014b50) {
      const len = v.getUint16(i + 28, true);
      if (dec.decode(new Uint8Array(buf, i + 46, Math.min(len, buf.byteLength - i - 46))).startsWith("word/media/")) n++;
    }
  return n;
}

const clean = (s: string) => s.replace(/[ \t\u00a0]+/g, " ").trim();

/** Reads the file. Throws "notDocx" when it is not a Word .docx (an old .doc, a renamed PDF…). */
export async function readDocx(file: File): Promise<WordText> {
  const buf = await file.arrayBuffer();
  const xml = await unzip(buf, "word/document.xml").catch(() => null);
  if (!xml) throw new Error("notDocx");
  const doc = new DOMParser().parseFromString(new TextDecoder().decode(xml), "application/xml");
  const paras: { style: string; text: string }[] = [];
  for (const p of Array.from(doc.getElementsByTagNameNS(W, "p"))) {
    const style = p.getElementsByTagNameNS(W, "pStyle")[0]?.getAttributeNS(W, "val") ?? "";
    let text = "";
    // Runs in order: text, tabs and line breaks (deleted text in tracked changes is skipped: it sits in w:delText)
    for (const n of Array.from(p.getElementsByTagNameNS(W, "*"))) {
      if (n.localName === "t") text += n.textContent ?? "";
      else if (n.localName === "tab") text += " ";
      else if (n.localName === "br" || n.localName === "cr") text += " ";
    }
    text = clean(text);
    if (text) paras.push({ style: style.toLowerCase(), text });
  }
  if (!paras.length) throw new Error("emptyDocx");

  // The title: a paragraph styled Title, else the first Heading 1, else the first paragraph when it is short
  let ti = paras.findIndex((x) => x.style === "title" || x.style === "titre");
  if (ti < 0) ti = paras.findIndex((x) => /^(heading1|titre1)$/.test(x.style));
  if (ti < 0 && paras[0].text.length <= 200 && !/[.!?]$/.test(paras[0].text)) ti = 0;
  const title = ti >= 0 ? paras[ti].text.slice(0, 200) : "";
  // The standfirst: a paragraph styled Subtitle
  const si = paras.findIndex((x, i) => i !== ti && (x.style === "subtitle" || x.style === "sous-titre"));
  const summary = si >= 0 ? paras[si].text.slice(0, 600) : "";
  const rest = paras.filter((_, i) => i !== ti && i !== si);
  // Headings inside the text keep their own line, without a final colon, so print sets them as subheadings
  const body = rest.map((x) => (/^(heading|titre)[2-6]$/.test(x.style) ? x.text.replace(/\s*:$/, "") : x.text)).join("\n\n");
  return { title, summary, body, paragraphs: rest.length, pictures: pictureCount(buf) };
}
