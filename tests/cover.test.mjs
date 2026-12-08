import test from 'node:test';import assert from 'node:assert/strict';import sharp from 'sharp';import {normalizeCoverImage} from '../build/cover-routes.js';import {autoCover,validCover} from '../build/cover-art.js';import {draftPlan,assetFromPlan,normalizePlan} from '../build/creation-engine.js';import {validateAsset} from '../build/asset-schema.js';
import {coverDesign,coverTitleLines} from '../build/cover-art.js';
test('所有主题及封面方案共享版式与文字标准，仍保留不同主题插画',()=>{
 const themes=['太阳系探索','温度计认识正负数','《春》五幅画卷阅读','杠杆平衡','切蛋糕认识平均分','函数坐标','电路实验','数轴比较','三角形内角和'];
 const illustrations=new Set();
 for(const title of themes)for(let revision=0;revision<4;revision++){
  const svg=autoCover({title,type:'quiz',definition:{cover:{mode:'auto',revision}}});
  assert.match(svg,/data-cover-standard="lumate-v2"/);assert.match(svg,/viewBox="0 0 800 450"/);
  assert.ok(svg.includes(`fill="${coverDesign.background}"`));assert.ok(svg.includes(`fill="${coverDesign.ink}"`));
  assert.match(svg,/<text x="48" y="150" font-size="32" font-weight="700">/);
  assert.match(svg,/data-cover-art="true"[^>]* x="480" y="96" width="272" height="248"/);
  illustrations.add(svg.split('data-cover-art="true"')[1]?.split('<g font-family=')[1]?.replace(/transform="[^"]+"/,''));
 }
 assert.ok(illustrations.size>=themes.length,'统一版式保留不同主题内容');
 const long='认识正数负数和零，通过温度计海平面及数轴探索生活中的有理数大小关系'.repeat(3);
 assert.equal(coverTitleLines(long).length,3);assert.ok(coverTitleLines(long)[2].endsWith('…'));
 assert.ok(coverTitleLines('WWW123 rational numbers 1/2 与 0.5 的比较').length<=3);
 assert.deepEqual(coverTitleLines('   '),['互动知识探索']);
});
test('方案与已生成作品使用同一封面修订，不能回落为方案1',()=>{const plan=draftPlan('拖动蛋糕等分认识分数',{cover:{mode:'auto',revision:1}}),asset=assetFromPlan(normalizePlan(plan));assert.equal(autoCover({...plan,definition:{board:plan.board}}),autoCover(asset));assert.match(autoCover(asset),/方案 2/);const prior=structuredClone(asset);prior.definition.cover_revision=3;assert.match(autoCover(prior),/方案 4/);});
test('封面与方案/课件版本共存，旧课件兼容且拒绝脚本和外链',()=>{const p=draftPlan('温度计讲正负数',{cover:{mode:'upload',imageId:'11111111-1111-4111-8111-111111111111'}}),a=assetFromPlan(normalizePlan(p));assert.deepEqual(a.definition.cover,p.cover);assert.equal(validateAsset(a).ok,true);delete a.definition.cover;assert.equal(validateAsset(a).ok,true);for(const c of [{mode:'upload',imageId:'https://evil.test/x'},{mode:'auto',script:'alert(1)'},{mode:'upload',imageId:'../secret'},{mode:'auto',url:'javascript:alert(1)'}]){assert.equal(validCover(c),false);a.definition.cover=c;assert.equal(validateAsset(a).ok,false)}});
test('自动封面跟随内容和组件，文本转义且无脚本执行或外链',()=>{const a=assetFromPlan(draftPlan('温度计讲正数负数',{title:'温度实验'}));const svg=autoCover(a);assert.match(svg,/温度实验/);assert.match(svg,/温度观察/);const apple=autoCover(assetFromPlan(draftPlan('搬动苹果说明正负数')));assert.notEqual(svg,apple);assert.match(apple,/动手搬运/);const bad=autoCover({...a,title:'<script>坏"标签</script>'});assert.doesNotMatch(bad,/<script>/);assert.match(bad,/&lt;script&gt;/);assert.doesNotMatch(svg,/<image|<script|onload=|href=/)});
test('动画封面优先呈现实际课件组件，其他动画按对象绘制而非统一播放图标',()=>{const pair=autoCover(assetFromPlan(draftPlan('制作数轴上的有理数大小比较动画，拖动两个数字球比较 1/2 和 0.5',{type:'interactive'})));assert.match(pair,/拖动数字/);assert.match(pair,/−3|1\/2/);assert.doesNotMatch(pair,/m594 147 48 33/);const appleAsset=assetFromPlan(draftPlan('搬动苹果说明正数负数和0',{type:'interactive'}));const apple=autoCover({...appleAsset,definition:{...appleAsset.definition,board:{...appleAsset.definition.board,animation:{objects:[]}}}});assert.match(apple,/动手搬运/);assert.match(apple,/ellipse/);assert.doesNotMatch(apple,/m594 147 48 33/);const water=autoCover(assetFromPlan(draftPlan('水循环动画，展示蒸发、凝结和降水',{type:'interactive'})));assert.doesNotMatch(water,/m594 147 48 33/);assert.match(water,/circle|ellipse|path/)});
test('真实图片解码、方向规范和元数据清理，输出统一16:9 WebP',async()=>{for(const format of ['png','jpeg','webp']){const raw=await sharp({create:{width:300,height:200,channels:3,background:'#aa88ee'}}).withMetadata({exif:{IFD0:{Artist:'private test author'}}}).toFormat(format).toBuffer();const result=await normalizeCoverImage(raw,'image/'+format),m=await sharp(result).metadata();assert.equal(m.format,'webp');assert.equal(m.width,960);assert.equal(m.height,540);assert.equal(m.exif,undefined);assert.equal(m.icc,undefined)}});
test('拒绝伪装图片、损坏图片、超大与动画类上传',async()=>{await assert.rejects(normalizeCoverImage(Buffer.from('<svg onload="alert(1)"></svg>'),'image/png'));const png=await sharp({create:{width:2,height:2,channels:3,background:'white'}}).png().toBuffer();await assert.rejects(normalizeCoverImage(png,'image/jpeg'));await assert.rejects(normalizeCoverImage(png.subarray(0,12),'image/png'));await assert.rejects(normalizeCoverImage(Buffer.alloc(4*1024*1024+1),'image/png'));const wide=await sharp({create:{width:4097,height:2,channels:3,background:'white'}}).png().toBuffer();await assert.rejects(normalizeCoverImage(wide,'image/png'))});

test('作品标题的教学主题优先于技术场景，数轴不再绘成函数图',()=>{
 const sea=autoCover({title:'海平面升降中的有理数加减法',type:'interactive',definition:{board:{widgets:[]}}});
 assert.match(sea,/以海平面为参照/);
 const spring=autoCover({title:'《春》五幅画卷·阅读理解闯关',type:'quiz'});
 assert.match(spring,/走进春日画卷/);
 const axis=autoCover({title:'有理数加法',type:'quiz'});
 assert.match(axis,/数轴与数值探索/);
 const renamed=autoCover({title:'太阳系探险',type:'quiz'});
 assert.match(renamed,/太阳系探索/);
 assert.notEqual(renamed,spring);
});
