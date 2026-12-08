import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,existsSync,mkdirSync,chmodSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
const root=process.cwd(),folder='.local/combined';mkdirSync(folder+'/tls',{recursive:true});mkdirSync(folder+'/backups',{recursive:true});
chmodSync(folder,0o700);chmodSync(folder+'/backups',0o700);
const parse=value=>Object.fromEntries(value.split('\n').filter(x=>x.includes('=')).map(x=>x.split(/=(.*)/s).slice(0,2)));
if(!existsSync(folder+'/ai.env'))writeFileSync(folder+'/ai.env','AI_PROVIDER=deepseek\nAI_MODEL=deepseek-chat\nAI_BASE_URL=https://api.deepseek.com\nAI_API_KEY=\nAI_TIMEOUT_MS=20000\n',{mode:0o600});
mkdirSync(folder+'/ai-config',{recursive:true,mode:0o700});
let aiEnv=readFileSync(folder+'/ai.env','utf8');
if(!/^AI_SETTINGS_ENCRYPTION_KEY=.+/m.test(aiEnv))aiEnv+='\nAI_SETTINGS_ENCRYPTION_KEY='+randomBytes(32).toString('hex')+'\n';
if(!/^AI_SETTINGS_FILE=.+/m.test(aiEnv))aiEnv+='AI_SETTINGS_FILE=/app/ai-config/settings.enc\n';
writeFileSync(folder+'/ai.env',aiEnv,{mode:0o600});
if(!existsSync(folder+'/compose.env')){
 const old=JSON.parse(execFileSync('docker',['inspect','lumate-api'],{encoding:'utf8'}))[0],env=parse(old.Config.Env.join('\n')),studio=parse(readFileSync('.env.docker.local','utf8'));
 writeFileSync(folder+'/lumate.env',Object.entries(env).filter(([k])=>!['PATH','HOSTNAME','HOME','GPG_KEY'].includes(k)).map(([k,v])=>k+'='+v).join('\n')+'\n',{mode:0o600});
 writeFileSync(folder+'/compose.env',`POSTGRES_PASSWORD=${studio.POSTGRES_PASSWORD}\nHOST_PORT=${studio.HOST_PORT||4320}\nSTUDIO_SOURCE=${root}\nLUMATE_SOURCE=${process.env.LUMATE_SOURCE||'/Users/xian/Documents/Codex/2026-11-20/lumate-v07'}\nCOMBINED_CLIENT_SECRET=${randomBytes(32).toString('base64url')}\nCOMBINED_WEBHOOK_SECRET=${randomBytes(32).toString('base64url')}\n`,{mode:0o600});
}
if(!existsSync(folder+'/tls/local.crt'))execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','365','-keyout',folder+'/tls/local.key','-out',folder+'/tls/local.crt','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,DNS:combined_gateway,IP:127.0.0.1'],{stdio:'ignore'});
console.log('本地联合配置已就绪；已有配置和密钥保留。数据库首次切换前请按文档备份。');
