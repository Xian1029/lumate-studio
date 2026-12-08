import {readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
const values=Object.fromEntries((await readFile('/private/tmp/lumate-studio-v061.env','utf8')).split('\n').filter(x=>x.includes('=')).map(x=>x.split(/=(.*)/s).slice(0,2)));
const child=spawn(process.execPath,['tests/e2e-expanded-scenes.mjs'],{stdio:'inherit',env:{...process.env,DATABASE_URL:`postgres://studio:${encodeURIComponent(values.POSTGRES_PASSWORD)}@127.0.0.1:55438/studio`}});child.on('exit',code=>process.exitCode=code??1);
