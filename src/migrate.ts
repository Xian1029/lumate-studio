import {readFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import pg from 'pg';

const db = new pg.Client({connectionString:process.env.DATABASE_URL});
await db.connect();
try {
  await db.query('CREATE TABLE IF NOT EXISTS schema_migrations(version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  for (const name of (await readdir(resolve('migrations'))).filter(x=>x.endsWith('.sql')).sort()) {
    if ((await db.query('SELECT 1 FROM schema_migrations WHERE version=$1',[name])).rowCount) continue;
    await db.query('BEGIN');
    try {await db.query(await readFile(resolve('migrations',name),'utf8'));await db.query('INSERT INTO schema_migrations(version) VALUES($1)',[name]);await db.query('COMMIT');console.log(`Applied ${name}`)}
    catch(e){await db.query('ROLLBACK');throw e}
  }
} finally {await db.end()}
