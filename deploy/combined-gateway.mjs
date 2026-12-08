import https from 'node:https';
import http from 'node:http';
import {readFileSync} from 'node:fs';
const tls={key:readFileSync('/tls/local.key'),cert:readFileSync('/tls/local.crt')};
function listener(port,studio,secure=true){
 const handler=(req,res)=>{
  if(!studio&&req.url==='/studio'){res.writeHead(302,{location:'http://127.0.0.1:4320/'});res.end();return}
  const isApi=req.url.startsWith('/api/'),host=studio?'web':isApi?'lumate_api':'lumate_web',targetPort=studio?4317:isApi?8000:3001;
  const publicHost=secure?`localhost:${port}`:`127.0.0.1:${port}`;
  const headers={...req.headers,'x-forwarded-proto':secure?'https':'http','x-forwarded-host':publicHost,host:publicHost};
  // 不接受外部提供的代理链；Studio 只信任本网关的固定容器 IP。
  delete headers['x-forwarded-for'];
  const upstream=http.request({hostname:host,port:targetPort,path:req.url,method:req.method,headers},answer=>{res.writeHead(answer.statusCode,answer.headers);answer.pipe(res)});
  upstream.setTimeout(600000,()=>upstream.destroy());
  upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502,{'content-type':'text/plain; charset=utf-8'});res.end('本地服务暂时不可用，请稍后重试。')});
  req.pipe(upstream);
 };
 (secure?https.createServer(tls,handler):http.createServer(handler)).listen(port,'0.0.0.0');
}
listener(3003,false,false);listener(4443,false);listener(4444,true);
