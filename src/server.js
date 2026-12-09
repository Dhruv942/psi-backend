import { pool } from './db.js';
import { createApp } from './app.js';
const port=Number(process.env.PORT||3000);
createApp(pool).listen(port,()=>console.log(`Exam marks API listening on ${port}`));
