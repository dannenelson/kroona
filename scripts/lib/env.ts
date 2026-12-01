/// <reference types="node" />
// Miljövariabler för skripten (brief 86). Läser .env (projektets URL och
// anon-nyckel) och .env.local (secret key och databaslösenord, gitignorerad).
// Nycklarna skrivs aldrig ut.
import { existsSync } from 'node:fs';
import path from 'node:path';

const root = path.join(__dirname, '..', '..');
for (const file of ['.env', '.env.local']) {
  const p = path.join(root, file);
  if (existsSync(p)) process.loadEnvFile(p);
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Saknar ${name}. Lägg in den i .env eller .env.local.`);
  return value;
}

export const env = {
  url: required('EXPO_PUBLIC_SUPABASE_URL'),
  anonKey: required('EXPO_PUBLIC_SUPABASE_ANON_KEY'),
  /** Ny secret key (sb_secret_…), service role-behörighet. Bara i skripten. */
  secretKey: required('SUPABASE_SECRET_KEY'),
  dbPassword: required('SUPABASE_DB_PASSWORD'),
  projectRef: new URL(required('EXPO_PUBLIC_SUPABASE_URL')).hostname.split('.')[0],
};

/** Session pooler (IPv4) för direkta SQL-kontroller. */
export const dbConfig = {
  host: 'aws-1-eu-north-1.pooler.supabase.com',
  port: 5432,
  user: `postgres.${env.projectRef}`,
  password: env.dbPassword,
  database: 'postgres',
  ssl: { rejectUnauthorized: false },
};
