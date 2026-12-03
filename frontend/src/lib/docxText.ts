// ============================================================================
// Topnet Solutions Academy — Raw text of a Word (.docx) file, in the browser
// A .docx is a zip; the text is in word/document.xml. One line per paragraph,
// "- " in front of list paragraphs (Word turns typed "- " into bullets).
// Uses the browser's DecompressionStream: no library.
// ============================================================================

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new ReadableStream<BufferSource>({
    start(controller) { controller.enqueue(new Uint8Array(data)); controller.close(); },
  }).pipeThrough(new DecompressionStream('deflate-raw'));
  const chunks: Uint8Array[] = [];
  const reader = stream.getReader();
  for (let r = await reader.read(); !r.done; r = await reader.read()) chunks.push(r.value);
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

/** Content of one file of a zip archive (stored or deflated), null if absent */
export async function readZipEntry(zip: ArrayBuffer, name: string): Promise<Uint8Array | null> {
  const bytes = new Uint8Array(zip);
  const view = new DataView(zip);
  // End of central directory: last "PK\5\6" record
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not a zip file');
  const entries = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  for (let e = 0; e < entries; e++) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localHeader = view.getUint32(offset + 42, true);
    const entryName = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    if (entryName === name) {
      const dataStart = localHeader + 30 + view.getUint16(localHeader + 26, true) + view.getUint16(localHeader + 28, true);
      const data = bytes.subarray(dataStart, dataStart + compressedSize);
      if (method === 0) return data;
      if (method === 8) return inflateRaw(data);
      throw new Error(`unsupported zip compression ${method}`);
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}

const decodeEntities = (s: string) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&');

/** Paragraph text of word/document.xml */
export function documentXmlToText(xml: string): string {
  const body = xml
    .replace(/<w:del\b[\s\S]*?<\/w:del>/g, '') // tracked deletions
    .replace(/<w:p\b[^>]*\/>/g, '<w:p></w:p>'); // empty paragraphs
  const paragraphs = body.match(/<w:p\b[\s\S]*?<\/w:p>/g) || [];
  return paragraphs.map((p) => {
    const text = (p.match(/<w:t(?:\s[^>]*)?>[^<]*<\/w:t>|<w:tab\/>|<w:br\/>/g) || [])
      .map((run) => (run === '<w:tab/>' ? '\t' : run === '<w:br/>' ? '\n' : decodeEntities(run.replace(/<[^>]+>/g, ''))))
      .join('');
    return /<w:numPr>/.test(p) && text.trim() ? `- ${text}` : text;
  }).join('\n');
}

/** File content through FileReader (Blob.text / arrayBuffer are missing in older browsers) */
export function readFile(file: Blob, as: 'text'): Promise<string>;
export function readFile(file: Blob, as: 'buffer'): Promise<ArrayBuffer>;
export function readFile(file: Blob, as: 'text' | 'buffer'): Promise<string | ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string | ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    if (as === 'text') reader.readAsText(file);
    else reader.readAsArrayBuffer(file);
  });
}

export async function docxToText(file: Blob): Promise<string> {
  const xml = await readZipEntry(await readFile(file, 'buffer'), 'word/document.xml');
  if (!xml) throw new Error('word/document.xml not found');
  return documentXmlToText(new TextDecoder().decode(xml));
}
