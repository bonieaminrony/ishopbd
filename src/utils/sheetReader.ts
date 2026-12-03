/**
 * Reads the first sheet of an Excel (.xlsx) or CSV file into rows of text, in the browser, with no
 * extra library: .xlsx is a zip of XML files, unpacked with the browser's DecompressionStream.
 * Old .xls files are not supported (save them as .xlsx or CSV first).
 */

export type SheetRows = string[][];

/** CSV / TSV text into rows (quotes, commas, semicolons or tabs, BOM). */
export function parseCsv(text: string): SheetRows {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] || '';
  const counts = { ',': (firstLine.match(/,/g) || []).length, ';': (firstLine.match(/;/g) || []).length, '\t': (firstLine.match(/\t/g) || []).length };
  const sep = (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || ',') as string;
  const rows: SheetRows = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== '')).map((r) => r.map((c) => c.trim()));
}

interface ZipEntry { name: string; method: number; compSize: number; offset: number }

function readZipDirectory(buf: Uint8Array): ZipEntry[] {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('এটা Excel (.xlsx) ফাইল মনে হচ্ছে না');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const out: ZipEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const compSize = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const offset = dv.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nameLen));
    out.push({ name, method, compSize, offset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

async function readZipEntry(buf: Uint8Array, e: ZipEntry): Promise<string> {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const nameLen = dv.getUint16(e.offset + 26, true);
  const extraLen = dv.getUint16(e.offset + 28, true);
  const start = e.offset + 30 + nameLen + extraLen;
  const data = buf.subarray(start, start + e.compSize);
  if (e.method === 0) return new TextDecoder().decode(data);
  if (e.method !== 8) throw new Error('এই Excel ফাইলটা পড়া যাচ্ছে না (CSV হিসেবে সেভ করে দিন)');
  if (typeof (globalThis as any).DecompressionStream !== 'function') {
    throw new Error('এই ব্রাউজারে Excel পড়া যায় না। ফাইলটা CSV হিসেবে সেভ করে আপলোড করুন।');
  }
  const stream = (new Response(data as any).body as ReadableStream).pipeThrough(new (globalThis as any).DecompressionStream('deflate-raw'));
  return await new Response(stream).text();
}

function colIndex(ref: string): number {
  const letters = (ref.match(/^[A-Z]+/i)?.[0] || 'A').toUpperCase();
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

const textOf = (el: Element | null | undefined) =>
  el ? Array.from(el.getElementsByTagName('t')).map((t) => t.textContent || '').join('') : '';

export async function parseXlsx(input: ArrayBuffer): Promise<SheetRows> {
  const buf = new Uint8Array(input);
  const entries = readZipDirectory(buf);
  const byName = new Map(entries.map((e) => [e.name, e]));
  const xml = (s: string) => new DOMParser().parseFromString(s, 'application/xml');

  let shared: string[] = [];
  const ss = byName.get('xl/sharedStrings.xml');
  if (ss) shared = Array.from(xml(await readZipEntry(buf, ss)).getElementsByTagName('si')).map((si) => textOf(si));

  // First sheet in the workbook's order
  let sheetPath = '';
  const wb = byName.get('xl/workbook.xml');
  const rels = byName.get('xl/_rels/workbook.xml.rels');
  if (wb && rels) {
    const first = xml(await readZipEntry(buf, wb)).getElementsByTagName('sheet')[0];
    const rid = first?.getAttribute('r:id') || first?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    const rel = Array.from(xml(await readZipEntry(buf, rels)).getElementsByTagName('Relationship')).find((r) => r.getAttribute('Id') === rid);
    const target = rel?.getAttribute('Target') || '';
    if (target) sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
  }
  if (!byName.has(sheetPath)) {
    sheetPath = entries.map((e) => e.name).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0] || '';
  }
  const sheet = byName.get(sheetPath);
  if (!sheet) throw new Error('Excel ফাইলে কোনো শিট পাওয়া যায়নি');

  const doc = xml(await readZipEntry(buf, sheet));
  const rows: SheetRows = [];
  for (const r of Array.from(doc.getElementsByTagName('row'))) {
    const row: string[] = [];
    for (const c of Array.from(r.getElementsByTagName('c'))) {
      const idx = colIndex(c.getAttribute('r') || '');
      const t = c.getAttribute('t');
      const v = c.getElementsByTagName('v')[0]?.textContent ?? '';
      let val = '';
      if (t === 's') val = shared[Number(v)] ?? '';
      else if (t === 'inlineStr') val = textOf(c.getElementsByTagName('is')[0]);
      else val = v;
      while (row.length < idx) row.push('');
      row[idx] = val.trim();
    }
    if (row.some((x) => x !== '')) rows.push(row);
  }
  return rows;
}

export async function readSheetFile(file: File): Promise<SheetRows> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xls')) throw new Error('পুরনো .xls ফাইল পড়া যায় না। Excel-এ খুলে .xlsx বা CSV হিসেবে সেভ করে দিন।');
  if (name.endsWith('.xlsx')) return parseXlsx(await file.arrayBuffer());
  return parseCsv(await file.text());
}
