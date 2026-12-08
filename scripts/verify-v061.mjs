// 必须只对隔离 V061 测试库运行；旧版回归脚本会创建虚构账号和作品。
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
const e=Object.fromEntries((await readFile('/private/tmp/lumate-studio-v061.env','utf8')).split('\n').filter(x=>x.includes('=')).map(x=>x.split(/=(.*)/s).slice(0,2)));
const env={...process.env,DATABASE_URL:`postgres://studio:${encodeURIComponent(e.POSTGRES_PASSWORD)}@127.0.0.1:55438/studio`,BASE_URL:'http://127.0.0.1:4317'};
const checks=[['build','npm',['run','build']],['unit','npm',['test']],...['integration-v061','e2e-v061','community','e2e-community','e2e-full-flow','e2e-tutor','e2e-lessons','e2e','e2e-pages','e2e-resume','e2e-mobile','creation'].map(x=>[x,'node',['tests/'+x+'.mjs']])];
await mkdir('test-artifacts/v061/logs',{recursive:true});const results=[];
for(const [name,command,args] of checks){const r=spawnSync(command,args,{env,encoding:'utf8',timeout:180000});const output=(r.stdout||'')+(r.stderr||'')+(r.error?.message||'');await writeFile(`test-artifacts/v061/logs/${name}.log`,output);results.push({name,command:[command,...args].join(' '),exit_code:r.status});console.log(name,r.status===0?'PASS':'FAIL');}
await writeFile('test-artifacts/v061/results.json',JSON.stringify(results,null,2));if(results.some(x=>x.exit_code!==0))process.exitCode=1;
