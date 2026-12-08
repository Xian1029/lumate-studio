import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import {resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
const skillsRoot=process.argv[2]||process.env.LUMATE_HYPERFRAMES_SKILLS_ROOT;
if(!skillsRoot)throw Error('请提供已安装的 HyperFrames skills 目录');
await access(resolve(skillsRoot,'hyperframes/SKILL.md'));await access(resolve(skillsRoot,'gsap/SKILL.md'));
const file=resolve('.local/skills/worker.json');let old;try{old=JSON.parse(await readFile(file,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
const config={token:old?.token||randomBytes(32).toString('hex'),port:old?.port||4356,skillsRoot:resolve(skillsRoot),codex:process.env.LUMATE_CODEX_BIN||'codex'};
await mkdir(resolve('.local/skills'),{recursive:true,mode:0o700});await writeFile(file,JSON.stringify(config),{mode:0o600});
const envFile=resolve('.local/combined/compose.env');const env=await readFile(envFile,'utf8');
const rows=env.split('\n').filter(line=>!/^CREATION_SKILLS_(?:URL|TOKEN)=/.test(line));rows.push('CREATION_SKILLS_URL=http://host.docker.internal:'+config.port,'CREATION_SKILLS_TOKEN='+config.token);
await writeFile(envFile,rows.join('\n')+'\n',{mode:0o600});console.log('Skills 本地连接已配置，密钥保存在忽略提交的本地目录。');
