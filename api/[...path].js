import { pool } from '../src/db.js';
import { createApp } from '../src/app.js';

const app = createApp(pool);
export default app;
