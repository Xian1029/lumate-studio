import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
test('自然语言修改读取最新版本提交，字段编辑保留原版本防止覆盖',async()=>{
 const source=fs.readFileSync(new URL('../dist/creation-ui.js',import.meta.url),'utf8');
 const code=source.slice(source.indexOf('async function call('),source.indexOf('\nfunction status('));
 const requests=[];const context=vm.createContext({AbortController,setTimeout,clearTimeout,Error,Number,JSON,host:{querySelector:()=>null},csrf:'',capabilities:{},showCreationProgress:()=>null,fetch:async(path,options)=>{requests.push({path,options});return {ok:true,json:async()=>options.method==='GET'?{project:{current_version:5}}:{version:6}}}});
 vm.runInContext(code,context);
 await context.call('/creation/projects/work/modify','POST',{instruction:'调整铺砖进度',expectedVersion:4});
 assert.equal(requests[0].path,'/api/creation/projects/work');assert.equal(JSON.parse(requests[1].options.body).expectedVersion,5);
 requests.length=0;
 await context.call('/creation/projects/work/modify','POST',{metadata:{title:'新标题'},expectedVersion:4});
 assert.equal(requests.length,1);assert.equal(JSON.parse(requests[0].options.body).expectedVersion,4);
});
