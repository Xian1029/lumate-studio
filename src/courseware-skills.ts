import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const cache=new Map<string,string>();
export async function coursewareSkills(stage:'design'|'generate'|'repair'|'edit',subject=''){
 const names=stage==='design'?['instructional-design','subject-adapter','interactive-design','assessment-generator']:stage==='generate'?['courseware-generator','educational-visual-design',...(/数学|物理|化学/.test(subject)?['simulation-generator']:[]),'courseware-validator']:stage==='repair'?['courseware-repair','courseware-validator']:['courseware-editor','courseware-validator'];
 const texts=await Promise.all(names.map(async name=>{if(!cache.has(name))cache.set(name,await readFile(new URL('../skills/courseware/'+name+'/SKILL.md',import.meta.url),'utf8'));return cache.get(name)!}));
 const revision=createHash('sha256').update(texts.join('\n')).digest('hex').slice(0,12);
 return {names,revision,instructions:texts.join('\n\n')};
}
