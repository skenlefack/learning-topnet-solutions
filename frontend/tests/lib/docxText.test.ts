// ============================================================================
// Topnet Solutions Academy — Raw text of a .docx (course import from Word)
// ============================================================================
import { describe, it, expect } from 'vitest';
import { deflateRawSync } from 'zlib';
import { documentXmlToText, readZipEntry } from '@/lib/docxText';

const XML = '<w:document><w:body>'
  + '<w:p><w:r><w:t># COURS : Test</w:t></w:r></w:p>'
  + '<w:p/>'
  + '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr><w:r><w:t xml:space="preserve">[x] </w:t></w:r><w:r><w:t>R&amp;D &lt;ok&gt;</w:t></w:r></w:p>'
  + '<w:p><w:r><w:t>a</w:t><w:tab/><w:t>b</w:t></w:r><w:del><w:r><w:delText>gone</w:delText></w:r></w:del></w:p>'
  + '</w:body></w:document>';

/** Minimal zip with one deflated file */
function zip(name: string, content: string): ArrayBuffer {
  const nameBytes = Buffer.from(name);
  const data = deflateRawSync(Buffer.from(content));
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8);
  local.writeUInt32LE(data.length, 18); local.writeUInt16LE(nameBytes.length, 26);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20); central.writeUInt16LE(nameBytes.length, 28); central.writeUInt32LE(0, 42);
  const centralOffset = 30 + nameBytes.length + data.length;
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10);
  end.writeUInt32LE(46 + nameBytes.length, 12); end.writeUInt32LE(centralOffset, 16);
  const all = Buffer.concat([local, nameBytes, data, central, nameBytes, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
}

describe('docx text', () => {
  it('gives one line per paragraph, "- " for list items, no deleted text', () => {
    expect(documentXmlToText(XML)).toBe('# COURS : Test\n\n- [x] R&D <ok>\na\tb');
  });

  it('reads a deflated file from a zip', async () => {
    const entry = await readZipEntry(zip('word/document.xml', XML), 'word/document.xml');
    expect(new TextDecoder().decode(entry!)).toBe(XML);
    expect(await readZipEntry(zip('a.txt', 'x'), 'word/document.xml')).toBeNull();
  });
});
