// 独立的本地联调服务，不是 Lumate 主系统，也不共享 Studio 数据库。
import http from 'node:http';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {readFile,writeFile,rename} from 'node:fs/promises';

const host=process.env.MOCK_BIND||'127.0.0.1',port=Number(process.env.MOCK_PORT||4331),origin=`http://127.0.0.1:${port}`;
const studio=process.env.MOCK_STUDIO_URL||'http://127.0.0.1:4319';
const studioPublic=process.env.MOCK_STUDIO_PUBLIC_URL||studio;
const clientId=process.env.MOCK_CLIENT_ID,clientSecret=process.env.MOCK_CLIENT_SECRET,webhookSecret=process.env.INTEGRATION_WEBHOOK_SECRET;
const user=process.env.MOCK_USER||'mock-student',password=process.env.MOCK_PASSWORD,subject=process.env.MOCK_SUBJECT||'mock-subject-001';
const course=process.env.MOCK_COURSE_ID||'mock-course-001',chapter=process.env.MOCK_CHAPTER_ID||'mock-chapter-001',point=process.env.MOCK_KNOWLEDGE_ID||'mock-knowledge-001',task=process.env.MOCK_TASK_ID||'mock-task-001';
const store=process.env.MOCK_RECEIPTS_FILE||'/private/tmp/lumate-studio-mock-receipts.json';
if(!clientId||!clientSecret||!password||!webhookSecret||webhookSecret.length<32)throw new Error('Mock 需要客户端凭证、测试密码与 Webhook 密钥');
const sig=(data,secret)=>createHmac('sha256',secret).update(data).digest('hex');
const equal=(a,b)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)};
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const form=async r=>{let body='';for await(const chunk of r){body+=chunk;if(body.length>20000)throw new Error('请求过大')}return new URLSearchParams(body)};
const json=(s,status,data)=>{s.writeHead(status,{'content-type':'application/json; charset=utf-8'});s.end(JSON.stringify(data))};
const page=(s,body)=>{s.writeHead(200,{'content-type':'text/html; charset=utf-8','referrer-policy':'no-referrer'});s.end(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>模拟 Lumate 学习空间</title><style>body{font:16px system-ui,sans-serif;background:#f4f6fb;color:#26334d;margin:0;padding:35px}main{max-width:760px;margin:auto;background:white;border-radius:20px;padding:30px}button,input{font:inherit;padding:10px;border-radius:10px}article{padding:18px;border:1px solid #dce2f0;border-radius:14px;margin:12px 0}</style><main><h1>模拟 Lumate 学习空间</h1><p>仅用于本地双系统契约测试；不包含真实学生资料。</p>${body}</main></html>`)};
const auth=r=>{const raw=r.headers.cookie?.match(/mock_session=([^;]+)/)?.[1]||'';return equal(raw,sig(subject,clientSecret))};
const basic='Basic '+Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
async function callStudio(path,method='GET',body){const response=await fetch(studio+path,{method,headers:{authorization:basic,'x-integration-origin':origin,...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(5000)});const data=await response.json();if(!response.ok)throw new Error(data.error||`Studio ${response.status}`);return data}
let receipts={};try{receipts=JSON.parse(await readFile(store,'utf8'))}catch{}
http.createServer(async(r,s)=>{try{
  const url=new URL(r.url,origin);
  if(url.pathname==='/health'){json(s,200,{status:'ok'});return}
  if(url.pathname==='/webhooks/studio-learning'&&r.method==='POST'){
    let raw='';for await(const chunk of r){raw+=chunk;if(raw.length>100000){json(s,413,{error:'请求过大'});return}}
    const timestamp=String(r.headers['x-studio-timestamp']||''),signature=String(r.headers['x-studio-signature']||''),eventId=String(r.headers['x-studio-event-id']||'');
    if(!/^\d{10}$/.test(timestamp)||Math.abs(Date.now()/1000-Number(timestamp))>300||!equal(signature,sig(`${timestamp}.${raw}`,webhookSecret))){json(s,401,{error:'签名或时间戳无效'});return}
    const event=JSON.parse(raw);if(event.event_id!==eventId){json(s,400,{error:'事件 ID 不一致'});return}
    if(receipts[eventId]){json(s,200,{accepted:true,duplicate:true});return}
    receipts[eventId]={event,received_at:new Date().toISOString()};await writeFile(store+'.tmp',JSON.stringify(receipts));await rename(store+'.tmp',store);json(s,200,{accepted:true,duplicate:false});return
  }
  if(url.pathname==='/mock/receipts'){if(!auth(r)){json(s,401,{error:'请先登录'});return}json(s,200,{items:Object.values(receipts)});return}
  if(url.pathname==='/mock/login'&&r.method==='POST'){const data=await form(r);if(data.get('username')!==user||data.get('password')!==password){page(s,'<p>测试账号或密码错误</p><a href="/">返回</a>');return}s.writeHead(303,{location:'/knowledge','set-cookie':`mock_session=${sig(subject,clientSecret)}; HttpOnly; SameSite=Lax; Path=/`});s.end();return}
  if(url.pathname==='/'||url.pathname==='/knowledge'&&!auth(r)){page(s,`<form method="post" action="/mock/login"><label>测试用户名 <input name="username" required></label><p><label>测试密码 <input name="password" type="password" required></label></p><button>进入模拟学习空间</button></form>`);return}
  if(url.pathname==='/knowledge'){const list=await callStudio(`/api/integrations/v1/assets?externalCourseId=${encodeURIComponent(course)}&externalChapterId=${encodeURIComponent(chapter)}&externalKnowledgePointId=${encodeURIComponent(point)}`);page(s,`<h2>模拟知识点：${escape(point)}</h2><p>课程：${escape(course)} · 章节：${escape(chapter)}</p>${list.items.map(a=>`<article><h3>${escape(a.title)}</h3><p>${escape(a.description)}</p><form method="post" action="/mock/launch"><input type="hidden" name="asset_id" value="${escape(a.id)}"><button>进入互动学习</button></form></article>`).join('')||'<p>没有已确认映射的互动课件。</p>'}<p><a href="/mock/receipts">查看回传结果</a></p>`);return}
  if(url.pathname==='/mock/launch'&&r.method==='POST'){if(!auth(r)){json(s,401,{error:'请先登录'});return}const data=await form(r),assetId=data.get('asset_id');const launch=await callStudio('/api/integrations/v1/launches','POST',{externalUserId:subject,externalCourseId:course,externalChapterId:chapter,externalKnowledgePointId:point,externalTaskId:task,assetId,returnTarget:origin+'/knowledge'});s.writeHead(303,{location:studioPublic+launch.entry_path});s.end();return}
  json(s,404,{error:'路径不存在'});
}catch(e){json(s,503,{error:e instanceof Error?e.message:'服务异常'})}}).listen(port,host,()=>console.log(`Mock Lumate on ${origin}`));
