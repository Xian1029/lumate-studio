import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
export const localOrigin='http://127.0.0.1:4320';
export const browserPath=process.env.CHROME_PATH||['/Users/xian/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
// Ephemeral session for the local acceptance environment; never change real passwords.
export function localAdminSession(){
 const value=JSON.parse(execFileSync('docker',['exec','-i','lumate-studio-web-1','node','--input-type=module'],{encoding:'utf8',input:"import pg from'pg';import{randomUUID,randomBytes,createHash}from'node:crypto';const db=new pg.Pool({connectionString:process.env.DATABASE_URL});const user=(await db.query(\"SELECT id FROM users WHERE role='admin' AND active=true ORDER BY created_at LIMIT 1\")).rows[0];if(!user)throw Error('local admin missing');const id=randomUUID(),token=randomBytes(32).toString('hex'),csrf=randomBytes(24).toString('hex');await db.query(\"INSERT INTO sessions(id,user_id,token_hash,csrf_token,expires_at) VALUES($1,$2,$3,$4,now()+interval '45 minutes')\",[id,user.id,createHash('sha256').update(token).digest('hex'),csrf]);console.log(JSON.stringify({id,token,csrf}));await db.end();"}));
 return {...value,cleanup(){if(!/^[0-9a-f-]{36}$/.test(value.id))throw Error('bad session id');execFileSync('docker',['exec','-i','lumate-studio-web-1','node','--input-type=module'],{input:"import pg from'pg';const db=new pg.Pool({connectionString:process.env.DATABASE_URL});await db.query('DELETE FROM sessions WHERE id=$1',['"+value.id+"']);await db.end();"})}};
}
