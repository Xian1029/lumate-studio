import {readFile} from 'node:fs/promises';
import {aggregateQualityEvents} from '../build/courseware-quality.js';

const path=process.argv[2];
if(!path){console.error('用法: node scripts/courseware-quality-report.mjs <结构化日志文件>');process.exit(2)}
const contents=await readFile(path,'utf8');
const events=contents.split(/\r?\n/).flatMap(line=>{const start=line.indexOf('{');if(start<0)return [];try{return [JSON.parse(line.slice(start))]}catch{return []}});
console.log(JSON.stringify({source:path,scope:'仅统计日志中已记录的质量事件；未记录的请求不纳入分母',...aggregateQualityEvents(events)},null,2));
