import { pool } from '../src/db.js';
import { importPdf } from '../src/pdf-import.js';
const file = process.argv[2];
if (!file) { console.error('Usage: npm run import:pdf -- path/to/marks.pdf'); process.exit(1); }
try {
  const result = await importPdf(pool, file);
  console.log(JSON.stringify({
    pages: result.pages,
    extractedRows: result.rows.length,
    imported: result.imported,
    warning: result.warning,
    firstRecord: result.rows[0],
    lastRecord: result.rows.at(-1)
  }, null, 2));
} catch (error) {
  if (error.code === 'ENOENT') {
    console.error(`PDF file not found: ${file}\nPass the real PDF filename or absolute path.`);
    process.exitCode = 1;
  } else {
    throw error;
  }
} finally { await pool.end(); }
