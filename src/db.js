import pg from 'pg';
import dotenv from 'dotenv';
dotenv.config();
// Hosted integrations commonly expose POSTGRES_URL while local development
// uses DATABASE_URL. Prefer the hosted URL when both are present.
export const connectionString = process.env.POSTGRES_DATABASE_URL_POOLED || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL || process.env.DATABASE_URL;
export const pool = new pg.Pool({ connectionString, max: 10, ssl: connectionString?.includes('localhost') ? undefined : { rejectUnauthorized: false } });
