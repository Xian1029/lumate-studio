// 在已有容器内运行；目标必须是专用的 studio_v061_upgrade 测试库。
import {readFile,readdir} from 'node:fs/promises';
import pg from 'pg';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const url=new URL(process.env.DATABASE_URL);url.pathname='/studio_v061_upgrade';process.env.DATABASE_URL=url.toString();
const db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();
try{
 if(!(await db.query("SELECT to_regclass('schema_migrations') AS t")).rows[0].t){
 for(const name of (await readdir('migrations')).filter(x=>x.endsWith('.sql')&&x<'009').sort()){
  await db.query(await readFile('migrations/'+name,'utf8'));await db.query('INSERT INTO schema_migrations(version) VALUES($1)',[name]);
 }
 }
 const uid='99999999-9999-4999-8999-999999999991',aid='99999999-9999-4999-8999-999999999992',sid='99999999-9999-4999-8999-999999999993';
 if(!(await db.query('SELECT 1 FROM users WHERE id=$1',[uid])).rowCount){
 await db.query("INSERT INTO users(id,email,display_name,password_hash,role) VALUES($1,'migration@example.test','历史测试','not-loginable','student')",[uid]);
 await db.query("INSERT INTO assets(id,title,subject,grade,type,status) VALUES($1,'历史课件','数学','小学','fraction','published')",[aid]);await db.query("INSERT INTO asset_versions(asset_id,version,definition) VALUES($1,1,'{}')",[aid]);
 await db.query("INSERT INTO learning_sessions(id,user_id,asset_id,asset_version,started_at,completed_at) VALUES($1,$2,$3,1,'2026-01-01','2026-01-02')",[sid,uid,aid]);
 await db.query("INSERT INTO assessment_results(session_id,result) VALUES($1,'{\"historical\":true}')",[sid]);
 }
 await import(pathToFileURL(resolve('build/migrate.js')).href);await import(pathToFileURL(resolve('build/migrate.js')).href+'?repeat=1');
 const old=(await db.query('SELECT active_seconds,time_source,completed_at,result FROM learning_sessions JOIN assessment_results ON session_id=id WHERE id=$1',[sid])).rows[0];
 assert.equal(old.active_seconds,null);assert.equal(old.time_source,null);assert.equal(old.result.historical,true);assert.equal(new Date(old.completed_at).toISOString().slice(0,10),'2026-01-02');
 console.log('PASS: 001–008 旧库→009 升级和重复执行，历史账号/课件/报告保留，未知历史时间仍为 NULL');
}finally{await db.end()}
