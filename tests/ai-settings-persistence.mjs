// Run against an explicitly supplied test database; isolates all writes in a temporary schema.
import pg from 'pg';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {initializeAiSettings,encryptSettings,publicSettings} from '../build/ai-settings.js';
const admin=new pg.Pool({connectionString:process.env.DATABASE_URL});
const schema='settings_test_'+randomBytes(8).toString('hex');
const dir=await mkdtemp(join(tmpdir(),'studio-settings-'));
let db;
try {
 await admin.query(`CREATE SCHEMA ${schema}`);
 db=new pg.Pool({connectionString:process.env.DATABASE_URL,options:`-c search_path=${schema}`});
 await db.query('CREATE TABLE system_settings(key text PRIMARY KEY,encrypted_value text NOT NULL,revision integer NOT NULL,updated_at timestamptz DEFAULT now())');
 const key=randomBytes(32);process.env.AI_SETTINGS_ENCRYPTION_KEY=key.toString('hex');process.env.AI_SETTINGS_FILE=join(dir,'old.enc');
 const value={provider:'deepseek',model:'deepseek-chat',apiKey:'test-only-not-a-real-key',enabled:false,timeoutMs:10000,revision:2};
 await writeFile(process.env.AI_SETTINGS_FILE,encryptSettings(value,key));
 await initializeAiSettings(db);
 assert.equal(publicSettings().revision,2);
 const stored=(await db.query('SELECT * FROM system_settings')).rows;
 assert.equal(stored.length,1);assert.ok(!stored[0].encrypted_value.includes(value.apiKey));
 await rm(process.env.AI_SETTINGS_FILE);
 await initializeAiSettings(db);assert.equal(publicSettings().revision,2);
 process.env.AI_SETTINGS_ENCRYPTION_KEY=randomBytes(32).toString('hex');
 await assert.rejects(initializeAiSettings(db));
 assert.equal((await db.query('SELECT encrypted_value FROM system_settings')).rows[0].encrypted_value,stored[0].encrypted_value);
 console.log('PASS: legacy import, encrypted PG storage, reload without file, wrong-key rejection without overwrite');
} finally {await db?.end();await admin.query(`DROP SCHEMA ${schema} CASCADE`);await admin.end();await rm(dir,{recursive:true,force:true});}
