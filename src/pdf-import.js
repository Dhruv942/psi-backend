import fs from 'node:fs/promises';

const aliases = {
  seatNumber: ['seat number', 'seat no', 'seat no.', 'roll number', 'roll no', 'roll no.', 'confirmation number', 'candidate number'],
  partA: ['part a', 'part-a', 'paper 1 part a', 'paper-1 part-a'],
  partB: ['part b', 'part-b', 'paper 1 part b', 'paper-1 part-b'],
  total: ['total', 'total marks', 'marks', 'paper 2 marks', 'paper-2 marks']
};

const normalize = value => String(value).toLowerCase().replace(/[._:()\-]/g, ' ').replace(/\s+/g, ' ').trim();
const number = (value, field) => {
  const cleaned = String(value ?? '').replace(/,/g, '').trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) throw new Error(`Invalid ${field} marks: ${value}`);
  return Number(cleaned);
};

function findColumn(header, names) {
  const normalized = normalize(header);
  return names.findIndex(name => normalized === normalize(name));
}

export function parseCandidateText(text) {
  const lines = text.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  const headerIndex = lines.findIndex(line => {
    const cells = line.split(/\s*\|\s*|\t+/);
    return cells.some(cell => findColumn(cell, aliases.seatNumber) >= 0) && cells.some(cell => findColumn(cell, aliases.total) >= 0);
  });
  if (headerIndex < 0) return [];
  const delimiter = lines[headerIndex].includes('|') ? /\s*\|\s*/ : /\t+/;
  const header = lines[headerIndex].split(delimiter);
  if (header.length === 1) {
    const compactHeader = normalize(lines[headerIndex]);
    const hasPartColumns = compactHeader.includes('part a') && compactHeader.includes('part b');
    const rows = [];
    for (const line of lines.slice(headerIndex + 1)) {
      const cells = line.split(/\s+/);
      const numeric = cells.slice(1).filter(cell => /^-?\d+(?:\.\d+)?$/.test(cell.replace(/,/g, '')));
      if (numeric.length < (hasPartColumns ? 3 : 1)) continue;
      const seatNumber = cells[0];
      if (!/^[A-Za-z0-9][A-Za-z0-9 /_-]*$/.test(seatNumber)) continue;
      rows.push({ seatNumber, partA: hasPartColumns ? number(numeric[0], 'Part A') : null, partB: hasPartColumns ? number(numeric[1], 'Part B') : null, total: number(numeric[numeric.length - 1], 'Total') });
    }
    return validateCandidateRows(rows);
  }
  const indices = Object.fromEntries(Object.entries(aliases).map(([key, values]) => [key, header.findIndex(cell => values.some(value => normalize(cell) === normalize(value)))]));
  if (indices.seatNumber < 0 || indices.total < 0) throw new Error('PDF table is missing seat number or total columns');
  return lines.slice(headerIndex + 1).flatMap(line => {
    const cells = line.split(delimiter).map(x => x.trim());
    if (cells.length < 2 || !cells[indices.seatNumber]) return [];
    const seatNumber = cells[indices.seatNumber];
    if (!/^[A-Za-z0-9][A-Za-z0-9 /_-]*$/.test(seatNumber)) return [];
    return [{
      seatNumber,
      partA: indices.partA >= 0 && cells[indices.partA] !== '' ? number(cells[indices.partA], 'Part A') : null,
      partB: indices.partB >= 0 && cells[indices.partB] !== '' ? number(cells[indices.partB], 'Part B') : null,
      total: number(cells[indices.total], 'Total')
    }];
  });
}

export function validateCandidateRows(rows) {
  const seen = new Set();
  for (const row of rows) {
    if (!row.seatNumber) throw new Error('Missing seat number');
    if (seen.has(row.seatNumber)) throw new Error(`Duplicate seat number: ${row.seatNumber}`);
    seen.add(row.seatNumber);
    if (!Number.isFinite(row.total)) throw new Error(`Invalid total marks for ${row.seatNumber}`);
  }
  return rows;
}

export async function extractPdf(filePath) {
  const buffer = await fs.readFile(filePath);
  const structured = await extractStructuredPdf(buffer);
  if (structured.rows.length) return structured;
  const pdfParse = (await import('pdf-parse')).default;
  const data = await pdfParse(buffer);
  return { pages: data.numpages, text: data.text, rows: validateCandidateRows(parseCandidateText(data.text)) };
}

async function extractStructuredPdf(buffer) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const document = await pdfjs.getDocument({ data: new Uint8Array(buffer), useWorkerFetch: false, isEvalSupported: false }).promise;
  const rows = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent({ disableCombineTextItems: true });
    const lines = new Map();
    for (const item of content.items) {
      const value = String(item.str || '').trim();
      if (!value) continue;
      const y = Math.round(item.transform[5] * 10) / 10;
      if (!lines.has(y)) lines.set(y, []);
      lines.get(y).push({ x: item.transform[4], value });
    }
    for (const cells of lines.values()) {
      const values = cells.sort((a, b) => a.x - b.x).map(cell => cell.value);
      if (values.length < 6 || !/^\d+$/.test(values[0]) || !/^\d{8}$/.test(values[1])) continue;
      const marks = values.slice(-4);
      if (!marks.every(value => /^-?\d+(?:\.\d+)?$/.test(value.replace(/,/g, '')))) continue;
      rows.push({ seatNumber: values[1], partA: number(marks[0], 'Part A'), partB: number(marks[1], 'Part B'), paper2: number(marks[2], 'Paper 2'), total: number(marks[3], 'Total') });
    }
  }
  return { pages: document.numPages, text: '', rows: validateCandidateRows(rows) };
}

export async function importPdf(pool, filePath) {
  const result = await extractPdf(filePath);
  if (!result.rows.length) return { ...result, imported: 0, warning: 'No candidate table found; no records were inserted.' };
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let imported = 0;
    for (let start = 0; start < result.rows.length; start += 500) {
      const batch = result.rows.slice(start, start + 500);
      const values = [];
      const placeholders = batch.map((row, index) => {
        const offset = index * 5;
        values.push(row.seatNumber, row.partA, row.partB, row.paper2 ?? null, row.total);
        return `($${offset + 1},$${offset + 2},$${offset + 3},$${offset + 4},$${offset + 5})`;
      });
      const inserted = await client.query(`INSERT INTO candidates (seat_number, part_a_marks, part_b_marks, paper_2_marks, total_marks) VALUES ${placeholders.join(',')} ON CONFLICT (seat_number) DO NOTHING`, values);
      imported += inserted.rowCount;
    }
    await client.query('COMMIT');
    return { ...result, imported };
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}
