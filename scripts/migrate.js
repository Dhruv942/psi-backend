import fs from 'node:fs/promises';
import { pool } from '../src/db.js';
await pool.query(await fs.readFile(new URL('../src/schema.sql', import.meta.url), 'utf8'));
await pool.end();
console.log('Migration complete');
