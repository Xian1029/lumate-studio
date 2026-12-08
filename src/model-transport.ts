const relayHostAllowed=new Set(['127.0.0.1','localhost','host.docker.internal']);

/** Route model traffic through the host-side worker when running in Docker.
 * The worker owns the protected provider settings and has host network access.
 */
export async function modelRequest(operation:string,payload:{messages:any[];temperature?:number;max_tokens?:number;response_format?:any},signal?:AbortSignal):Promise<Response>{
 const relayUrl=process.env.CREATION_SKILLS_URL,relayToken=process.env.CREATION_SKILLS_TOKEN;
 if(relayUrl&&relayToken){
  const base=new URL(relayUrl);
  if(base.protocol!=='http:'||!relayHostAllowed.has(base.hostname)||relayToken.length<32)throw Error('本地 AI 中转配置无效，请检查管理员 AI 设置');
  let response:Response;
  try{response=await fetch(new URL('/model',base),{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+relayToken},body:JSON.stringify({operation,messages:payload.messages,temperature:payload.temperature,max_tokens:payload.max_tokens,response_format:payload.response_format}),signal})}
  catch(error){if((error as any)?.name==='AbortError')throw error;throw Error('无法连接本地 AI 中转服务；创意已保留，请稍后重试或检查 Skills 工作器状态')}
  if(!response.ok)return response;
  const envelope:any=await response.json();
  if(!envelope?.output||typeof envelope.output!=='object')throw Error('本地 AI 中转服务未返回有效模型结果');
  return new Response(JSON.stringify(envelope.output),{status:200,headers:{'Content-Type':'application/json; charset=utf-8'}});
 }
 const key=process.env.AI_API_KEY;if(!key)throw Error('未配置 AI Key，请在管理员 AI 设置中启用模型服务');
 const base=(process.env.AI_BASE_URL||'https://api.deepseek.com').replace(/\/?$/,'/'),url=new URL('chat/completions',base);
 try{return await fetch(url,{method:'POST',redirect:'error',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({model:process.env.AI_MODEL||'deepseek-chat',...payload}),signal})}
 catch(error){if((error as any)?.name==='AbortError')throw error;throw Error('连接 AI 模型服务失败；创意已保留，请检查服务地址和网络后重试')}
}
