// Run inside the production Studio web container after migrations are complete.
// Never print the shared secret or send it to the browser.
import pg from 'pg';
import {createHash} from 'node:crypto';

const id='school-platform';
const secret=process.env.LUMATE_STUDIO_CLIENT_SECRET||'';
const origin=process.env.INTEGRATION_CLIENT_ORIGIN||'';
const webhook=process.env.INTEGRATION_CLIENT_WEBHOOK_URL||'';
const returnUrl=process.env.INTEGRATION_CLIENT_RETURN_URL||'';
const validHttps=(value)=>{
  try{
    const url=new URL(value);
    return url.protocol==='https:'&&!url.username&&!url.password&&!url.hash;
  }catch{return false;}
};
if(secret.length<32||!validHttps(origin)||new URL(origin).origin!==origin||
   !validHttps(webhook)||!validHttps(returnUrl)||new URL(returnUrl).origin!==origin){
  throw new Error('线上客户端配置不完整：需要至少 32 字符的密钥及有效 HTTPS 地址');
}
const hash=createHash('sha256').update(secret).digest('hex');
const db=new pg.Client({connectionString:process.env.DATABASE_URL});
await db.connect();
try{
  await db.query('BEGIN');
  const current=(await db.query('SELECT secret_hash,enabled FROM integration_clients WHERE id=$1 FOR UPDATE',[id])).rows[0];
  if(current&&current.secret_hash!==hash)throw new Error('school-platform 已存在且密钥不同；请先核对两端配置，不自动轮换密钥');
  if(current&&!current.enabled)throw new Error('school-platform 已停用；请先在管理员页面确认是否重新启用');
  if(current){
    await db.query('UPDATE integration_clients SET name=$2,origin=$3,webhook_url=$4,return_urls=$5 WHERE id=$1',
      [id,'线上 Lumate',origin,webhook,[returnUrl]]);
  }else{
    await db.query('INSERT INTO integration_clients(id,name,secret_hash,secret_suffix,origin,webhook_url,return_urls,scopes) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
      [id,'线上 Lumate',hash,secret.slice(-4),origin,webhook,[returnUrl],['assets:read','launch:create','results:receive','sessions:read']]);
  }
  await db.query('COMMIT');
  process.stdout.write(`客户端 ${id} 已登记，页面来源 ${origin}；密钥未输出。\n`);
}catch(error){
  await db.query('ROLLBACK');
  throw error;
}finally{await db.end();}
