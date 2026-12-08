import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {draftPlan,assetFromPlan} from '../build/creation-engine.js';
import {validateAsset} from '../build/asset-schema.js';
import {catalog,sceneTypes} from '../build/scene-catalog.js';
import {assertSpecialistCompatibility,supportsTemplateComposition} from '../build/creation-capabilities.js';

const source=readFileSync(new URL('../dist/creation-ui.js',import.meta.url),'utf8');
const match=source.match(/const supportedIdeas=(\[[\s\S]*?\]);\nconst availableIdeas=/);
assert.ok(match,'创作页必须保留可核验的示例定义');
const ideas=vm.runInNewContext(match[1]);

test('每张可见灵感卡都能由对应示例引擎生成有效互动课件',()=>{
  assert.equal(ideas.length,sceneTypes.length);
  assert.deepEqual(new Set(ideas.map(idea=>idea.type)),new Set(sceneTypes));
  for(const idea of ideas){
    assert.ok(catalog[idea.type],`${idea.title} 必须对应已注册场景`);
    assert.ok(idea.action&&idea.feedback&&idea.scope,`${idea.title} 必须说明操作、反馈和范围`);
    const prompt='【互动课件】'+idea.prompt;
    assert.doesNotThrow(()=>assertSpecialistCompatibility(prompt,idea.type),idea.title);
    if(idea.type==='interactive')assert.equal(supportsTemplateComposition(prompt),true,idea.title);
    const plan=draftPlan(prompt,{type:idea.type,title:idea.title});
    const asset=assetFromPlan(plan);
    assert.equal(plan.type,idea.type,`${idea.title} 的方案场景`);
    assert.equal(plan.title,idea.title,`${idea.title} 的作品标题`);
    assert.equal(asset.type,idea.type,`${idea.title} 的作品场景`);
    assert.equal(validateAsset(asset).ok,true,`${idea.title} 的最终作品结构`);
  }
});
