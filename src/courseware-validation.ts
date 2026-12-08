import {chromium} from 'playwright';
import {coursewareMath} from './courseware-math.js';
import {evalExpr,type GraphicTask,type Expr} from './graphic-engine.js';
import {existsSync} from 'node:fs';
import {sandboxDocument} from './courseware-sandbox.js';
import {coursewareIssues,type CoursewareModule} from './courseware-runtime.js';
let queue:Promise<unknown>=Promise.resolve();
type ModelChecks={triangle?:boolean;lever?:boolean;fraction?:boolean;motion?:boolean;clock?:boolean;pythagoras?:boolean;tiling?:boolean;sourceContract?:boolean;objectDrag?:boolean;tasks?:GraphicTask[]};
// Serialize headless browsers to bound memory during concurrent generation.
export function verifyCoursewareModule(module:CoursewareModule,parameters:any,mathematics:ModelChecks={}):Promise<{checks:number}>{
 const run=queue.then(async()=>{const first=await verify(module,parameters,mathematics,true);return first.corrected?{checks:(await verify(module,parameters,mathematics,false)).checks}:{checks:first.checks}});queue=run.catch(()=>{});return run;
}
async function verify(module:CoursewareModule,parameters:any,mathematics:ModelChecks,allowCheckRepair:boolean){
 if(mathematics.triangle&&!module.checks?.some(c=>c.action==='drag'))throw Error('三角形顶点实验需要一次真实拖动检查');
 const issues=coursewareIssues({version:1,engine:'sandbox',modules:[module]});if(issues.length)throw Error(issues.join('；'));
 const executable=process.env.COURSEWARE_BROWSER_PATH||['/usr/bin/chromium-browser','/usr/bin/chromium','/Users/xian/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
 const browser=await chromium.launch({headless:true,...(executable?{executablePath:executable}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:1080,height:850},reducedMotion:mathematics.motion?'no-preference':'reduce'}),errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',route=>route.abort());
  await page.setContent('<iframe title="验收课件" sandbox="allow-scripts" style="width:100%;height:750px;border:0"></iframe>');
  await page.evaluate(({html})=>{addEventListener('message',e=>{if(e.source!==document.querySelector('iframe')?.contentWindow)return;if(e.data?.type==='error')document.body.dataset.error=e.data.error;if(e.data?.type==='ready')document.body.dataset.ready='true';if(e.data?.type==='state')document.body.dataset.state=JSON.stringify(e.data.parameters)});document.querySelector('iframe')!.srcdoc=html},{html:sandboxDocument(module,parameters,'validation123456')});
  await page.waitForFunction(()=>document.body.dataset.ready==='true'||!!document.body.dataset.error,{},{timeout:7000});
  const error=await page.evaluate(()=>document.body.dataset.error);if(error)throw Error(error);
  const frame=page.frameLocator('iframe');
  if(mathematics.sourceContract&&!await frame.locator('#lesson [data-model]').count())throw Error('主模型缺少可见的data-model标记，无法独立核对图形状态变化');
  if(mathematics.objectDrag&&!await frame.locator('#lesson [data-drag]').count())throw Error('原始需求要求拖动对象，但画面没有可拖动目标');
  const independentlyDragged=mathematics.objectDrag&&!module.checks?.some(c=>c.action==='drag')?await verifyIndependentDrag(page,frame,module,parameters,!!mathematics.sourceContract):false;
  if(/匹配|配对|结构梳理|拖拽标签/.test(module.title+' '+module.goal+' '+module.html+' '+module.js)){
   const answerLeak=await frame.locator('#lesson').evaluate((root:any)=>{
    const slots=[...root.querySelectorAll('[data-match-slot],[data-drop-slot],.drop-slot,.slot')];
    const choices=[...root.querySelectorAll('[data-match-choice],[data-match-item],.match-option,.tag')];
    const normalize=(value:string)=>value.normalize('NFKC').replace(/[\s\p{P}\p{S}]+/gu,'').toLowerCase();
    const text=(node:Element)=>{
     const explicit=node.querySelector('[data-match-hint],[data-slot-hint],.slot-content,.drop-slot-content,.slot-hint');
     if(explicit)return explicit.textContent||'';
     const clone=node.cloneNode(true) as Element;
     clone.querySelectorAll('.slot-label,[data-slot-label],.drop-slot-label,[aria-hidden="true"]').forEach((el:Element)=>el.remove());
     return clone.textContent||'';
    };
    return slots.flatMap((slot:Element)=>choices.map((choice:Element)=>({slot:text(slot).trim(),choice:(choice.textContent||'').trim()})).filter((pair:{slot:string;choice:string})=>normalize(pair.choice).length>=3&&normalize(pair.slot).includes(normalize(pair.choice))));
   });
   if(answerLeak.length)throw Error('匹配题把待选答案预先写进了空白位置，题目会变成照抄。请让空位显示问题线索或中性提示，答案只能出现在待选标签中；错误反馈也不得提前列出答案：'+JSON.stringify(answerLeak.slice(0,4)));
  }
  let triangleAngles=await verifyMathematics(frame,mathematics);
  await verifyPhysics(frame,!!mathematics.lever);
  let changed=independentlyDragged?1:0,corrected=false,dragVisualChanged=independentlyDragged;
  for(const [checkIndex,check] of module.checks.entries()){
   for(const setup of check.setup||[]){const control=frame.locator(setup.target).first();await control.waitFor({state:'visible',timeout:2500});if(setup.action==='click')await control.click();else if(await control.evaluate(el=>el.tagName==='SELECT'))await control.selectOption(setup.value!);else await control.evaluate((el:HTMLInputElement,value:string)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}))},setup.value!)}
   const before=await frame.locator('#lesson').innerHTML();
   const modelBefore=mathematics.sourceContract&&check.action==='drag'?await modelSignature(frame):null;
   const beforeState=await reportedParameters(page,parameters);
   const observable=frame.locator(check.expect).first();
   // A result may legitimately appear only after the learner acts. The check
   // still has to find it after the action and prove that it changed.
   const beforeVisible=await observable.isVisible();
   const beforeText=beforeVisible?String(await observable.textContent()||'').trim():'';
   const progressSelector=beforeVisible?await observable.getAttribute('data-progress-items'):null;
   const countVisible=async()=>progressSelector?await frame.locator(progressSelector).evaluateAll((els:Element[])=>els.filter(el=>{const b=el.getBoundingClientRect(),s=getComputedStyle(el);return b.width>0&&b.height>0&&s.display!=='none'&&s.visibility!=='hidden'}).length):null;
   const beforeItems=await countVisible();
   const target=frame.locator(check.target).first();await target.waitFor({state:'visible',timeout:mathematics.motion?5000:2500});
   if(check.action==='click')try{await target.click({timeout:2500});}catch(error){if(await target.isDisabled())throw Error('交互检查点击了禁用控件：'+check.target+'。请根据前置检查后的实际状态选择仍可执行的操作，不能重复点击已到边界的按钮。');throw error}
   else if(check.action==='input'){if(await target.evaluate(el=>el.tagName==='SELECT'))await target.selectOption(check.value!);else await target.fill(check.value!);await target.dispatchEvent('input');}
   else {
    const point=await target.boundingBox();if(!point)throw Error('拖动目标没有可见图形');
    const offset=await target.evaluate((element:Element,coords:{x:number;y:number})=>{
     const surface=element.closest('[data-surface]')||element.closest('svg')||element.closest('#lesson');if(!surface)return null;
     const rect=surface.getBoundingClientRect(),targetRect=element.getBoundingClientRect();let x:number,y:number;
     if(surface instanceof SVGSVGElement&&surface.getScreenCTM()){
      const p=surface.createSVGPoint();p.x=coords.x;p.y=coords.y;const q=p.matrixTransform(surface.getScreenCTM()!);x=q.x;y=q.y;
     }else{const view=(surface as SVGSVGElement).viewBox?.baseVal;x=rect.left+(coords.x-(view?.x||0))*rect.width/(view?.width||rect.width);y=rect.top+(coords.y-(view?.y||0))*rect.height/(view?.height||rect.height)}
     return {x:x-targetRect.left,y:y-targetRect.top};
    },{x:Number(check.x),y:Number(check.y)});
    if(!offset||!Number.isFinite(offset.x)||!Number.isFinite(offset.y))throw Error('拖动目标缺少有效的坐标面');
    await page.mouse.move(point.x+point.width/2,point.y+point.height/2);await page.mouse.down();await page.mouse.move(point.x+offset.x,point.y+offset.y,{steps:5});await page.mouse.up();
   }
   let assertionPassed=true;
   try{await frame.locator(check.expect).filter({hasText:check.text}).first().waitFor({state:'visible',timeout:mathematics.motion?15000:3000});}catch{assertionPassed=false}
   const afterVisible=await observable.isVisible();
   let afterText=afterVisible?String(await observable.textContent()||'').trim():'';
   if((!assertionPassed||afterText===beforeText)&&allowCheckRepair&&mathematics.tasks?.length){
    const fromMath=await recoverObservedMathCheck(page,check,parameters,mathematics.tasks,beforeState,beforeText,afterText);
    if(fromMath){assertionPassed=true;corrected=true}
    else if(check.action==='input'){const recovered=await recoverNoopInputCheck(page,frame,check,parameters,mathematics.tasks,beforeText);if(recovered){afterText=recovered;assertionPassed=true;corrected=true}}
   }
   if(!assertionPassed){
    if(allowCheckRepair&&checkIndex===0&&check.action==='drag'&&!check.setup?.length&&await recoverDragTargetCoordinate(page,frame,module,parameters,check))return {checks:module.checks.length,corrected:true};
    const actual=await frame.locator(check.expect).allTextContents();const runtime=await page.evaluate(()=>document.body.dataset.error||'');const afterState=await reportedParameters(page,parameters);throw Error('交互断言失败：'+JSON.stringify(check)+'；实际可见内容：'+actual.join(' ').slice(0,300)+'；可信状态前后：'+JSON.stringify({before:beforeState,after:afterState}).slice(0,700)+'；运行错误：'+runtime)
   }
   if(afterText===beforeText){
    if(allowCheckRepair&&check.action==='click'&&!check.setup?.length&&mathematics.tasks?.length&&await recoverBoundaryActionCheck(page,frame,check,parameters,mathematics.tasks))return {checks:module.checks.length,corrected:true};
    throw Error('交互没有改变被检查的可见读数：'+JSON.stringify({action:check.action,target:check.target,expect:check.expect,before:beforeText,expected:check.text,after:afterText})+'。检查必须先执行必要前置操作，并选择会改变该读数的输入；不能把操作前已存在的值当作通过。');
   }
   if(mathematics.tasks?.some(task=>task.kind==='number')&&/^[-+]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(afterText)){
    const afterState=await reportedParameters(page,parameters);
    const afterItems=await countVisible();
    const provedLocalProgress=beforeItems!==null&&afterItems!==null&&beforeItems!==afterItems&&Number(beforeText)===beforeItems&&Number(afterText)===afterItems;
    if(!provedLocalProgress&&!Object.keys(parameters).some(key=>Number.isFinite(beforeState[key])&&Number.isFinite(afterState[key])&&Math.abs(beforeState[key]!-afterState[key]!)>1e-8))throw Error('数值读数变化没有对应的可信参数更新：'+check.expect+'。仅改变画面文字不能作为真实交互验收。');
   }
   triangleAngles=await verifyMathematics(frame,check.action==='drag'||check.action==='input'?mathematics:{},triangleAngles)||triangleAngles;
   await verifyPhysics(frame,!!mathematics.lever);
   if(await frame.locator('#lesson').innerHTML()!==before)changed++;
   if(modelBefore!==null&&await modelSignature(frame)!==modelBefore)dragVisualChanged=true;
  }
  // Model-authored checks cannot prove that controls omitted from those checks
  // work, or that a button keeps a slider in sync. Exercise every declared
  // numeric input independently, then inspect the controls after each action.
  await verifyControlContract(page,frame,module,parameters,!!mathematics.tiling,!!mathematics.sourceContract,dragVisualChanged);
  const boundaries=mathematics.fraction?await verifyFractionBoundaries(page,frame,parameters):0;
  if(mathematics.pythagoras)await verifyPythagoras(page,frame,parameters);
  if(mathematics.clock)await verifyClock(frame);
  if(mathematics.motion){
   // Start fresh so independently checking a spin does not alter declared checks.
   await page.evaluate(({html})=>{delete document.body.dataset.ready;delete document.body.dataset.error;delete document.body.dataset.state;document.querySelector('iframe')!.srcdoc=html},{html:sandboxDocument(module,parameters,'validation123456')});
   await page.waitForFunction(()=>document.body.dataset.ready==='true'||!!document.body.dataset.error,{},{timeout:7000});
   await verifyRotation(page,frame);
  }
  await verifySvgAtParameterMaxima(page,frame,parameters);
  for(const width of [1080,390,320]){await page.setViewportSize({width,height:850});const overflow=await frame.locator('body').evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);if(overflow){const offenders=await frame.locator('body').evaluate(()=>[...document.querySelectorAll('body *')].filter(el=>{const b=el.getBoundingClientRect();return b.width>innerWidth||b.right>innerWidth+2}).slice(0,8).map(el=>({element:el.tagName+'#'+el.id+'.'+String(el.className),width:Math.round(el.getBoundingClientRect().width),minWidth:getComputedStyle(el).minWidth})));throw Error('页面在'+width+'px宽度横向溢出：'+JSON.stringify(offenders));}await verifySvgLegibility(frame,width)}
  if(!changed)throw Error('操作没有改变可见模型或读数');
  const runtimeError=await page.evaluate(()=>document.body.dataset.error);if(runtimeError)throw Error(runtimeError);
  if(errors.length)throw Error(errors.join('；'));
  return {checks:module.checks.length+boundaries+(mathematics.motion?1:0),corrected};
 }finally{await browser.close()}
}

async function modelSignature(frame:any){return frame.locator('#lesson [data-model]').first().evaluate((element:Element)=>{
 const clone=element.cloneNode(true) as Element;
 clone.querySelectorAll('text,tspan,title,desc,output').forEach(node=>node.remove());
 const walk=document.createTreeWalker(clone,NodeFilter.SHOW_TEXT);const nodes:Node[]=[];while(walk.nextNode())nodes.push(walk.currentNode);nodes.forEach(node=>node.textContent='');
 const canvases=[...element.querySelectorAll('canvas')].map(canvas=>{try{return canvas.toDataURL()}catch{return ''}});
 return clone.outerHTML+canvases.join('|');
})}

async function verifyIndependentDrag(page:any,frame:any,module:CoursewareModule,parameters:any,sourceContract:boolean){
 const reset=async()=>{await page.evaluate(({html}:{html:string})=>{delete document.body.dataset.ready;delete document.body.dataset.error;delete document.body.dataset.state;document.querySelector('iframe')!.srcdoc=html},{html:sandboxDocument(module,parameters,'validation123456')});await page.waitForFunction(()=>document.body.dataset.ready==='true'||!!document.body.dataset.error,{},{timeout:7000});const error=await page.evaluate(()=>document.body.dataset.error);if(error)throw Error(error)};
 const slots=frame.locator('#lesson [data-match-slot],#lesson [data-drop-slot],#lesson [data-drop-zone],#lesson [data-slot],#lesson .drop-slot,#lesson .slot');
 const slotCount=Math.min(await slots.count(),6);
 const destinations:{x:number;y:number}[]=[];
 for(let i=0;i<slotCount;i++){const box=await slots.nth(i).boundingBox();if(box)destinations.push({x:box.x+box.width/2,y:box.y+box.height/2})}
 const surface=frame.locator('#lesson [data-surface],#lesson svg').first(),surfaceBox=await surface.count()?await surface.boundingBox():await frame.locator('#lesson').boundingBox();
 if(surfaceBox)for(const y of [.25,.5,.75])for(const x of [.25,.5,.75])destinations.push({x:surfaceBox.x+surfaceBox.width*x,y:surfaceBox.y+surfaceBox.height*y});
 if(!destinations.length)throw Error('原始需求要求拖动对象，但缺少可见的拖放区域');
 for(const destination of destinations.slice(0,12)){
  await reset();const draggable=frame.locator('#lesson [data-drag]').first(),from=await draggable.boundingBox();if(!from)continue;
  const start={x:from.x+from.width/2,y:from.y+from.height/2};if(Math.hypot(destination.x-start.x,destination.y-start.y)<20)continue;
  const before=sourceContract?await modelSignature(frame):await frame.locator('#lesson').innerHTML();
  const slotBefore=slotCount?await slots.allInnerTexts():[];
  const stateBefore=await reportedParameters(page,parameters);
  await page.mouse.move(start.x,start.y);await page.mouse.down();await page.mouse.move(destination.x,destination.y,{steps:6});await page.mouse.up();await page.waitForTimeout(90);
  const runtimeError=await page.evaluate(()=>document.body.dataset.error);if(runtimeError)throw Error(runtimeError);
  const after=sourceContract?await modelSignature(frame):await frame.locator('#lesson').innerHTML();
  const slotAfter=slotCount?await slots.allInnerTexts():[];
  const stateAfter=await reportedParameters(page,parameters);
  if(JSON.stringify(stateAfter)!==JSON.stringify(stateBefore)||after!==before&&(!slotCount||JSON.stringify(slotAfter)!==JSON.stringify(slotBefore))) {await reset();return true}
 }
 await reset();throw Error('原始需求要求拖动对象，但实际拖放后教学模型、目标位置和可信状态都未变化');
}

// Model-authored drag coordinates are advisory. If the first coordinate misses,
// search only visible targets, and accept a replacement coordinate only when
// the originally expected value, trusted state and main drawing all change.
// The entire module is then verified again from a fresh iframe.
async function recoverDragTargetCoordinate(page:any,frame:any,module:CoursewareModule,parameters:any,check:CoursewareModule['checks'][number]){
 const reset=async()=>{await page.evaluate(({html}:{html:string})=>{delete document.body.dataset.ready;delete document.body.dataset.error;delete document.body.dataset.state;document.querySelector('iframe')!.srcdoc=html},{html:sandboxDocument(module,parameters,'validation123456')});await page.waitForFunction(()=>document.body.dataset.ready==='true'||!!document.body.dataset.error,{},{timeout:7000})};
 const selectors='#lesson [data-drop-slot],#lesson [data-drop-zone],#lesson [data-object],#lesson [data-target],#lesson svg rect,#lesson svg circle,#lesson svg ellipse';
 await reset();
 const destinations=frame.locator(selectors),count=Math.min(await destinations.count(),24);
 for(let index=0;index<count;index++){
  await reset();
  const actor=frame.locator(check.target).first(),destination=destinations.nth(index);
  if(!await actor.isVisible()||!await destination.isVisible())continue;
  if(await destination.evaluate((el:Element)=>!!el.closest('[data-drag]')))continue;
  const from=await actor.boundingBox(),to=await destination.boundingBox();if(!from||!to||to.width<4||to.height<4)continue;
  const screen={x:to.x+to.width/2,y:to.y+to.height/2};
  if(Math.hypot(screen.x-from.x-from.width/2,screen.y-from.y-from.height/2)<20)continue;
  const local=await destination.evaluate((el:Element,actorSelector:string)=>{
   const drag=el.ownerDocument.querySelector(actorSelector),surface=drag?.closest('[data-surface]')||drag?.closest('svg')||drag?.closest('#lesson');if(!surface)return null;
   const box=el.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2;
   if(surface instanceof SVGSVGElement&&surface.getScreenCTM()){const p=surface.createSVGPoint();p.x=x;p.y=y;const q=p.matrixTransform(surface.getScreenCTM()!.inverse());return {x:q.x,y:q.y}}
   const rect=surface.getBoundingClientRect(),view=(surface as SVGSVGElement).viewBox?.baseVal;
   return {x:(x-rect.left)/rect.width*(view?.width||rect.width)+(view?.x||0),y:(y-rect.top)/rect.height*(view?.height||rect.height)+(view?.y||0)};
  },check.target);
  if(!local||!Number.isFinite(local.x)||!Number.isFinite(local.y))continue;
  const observable=frame.locator(check.expect).first(),beforeState=await reportedParameters(page,parameters),beforeText=await observable.isVisible()?String(await observable.textContent()||'').trim():'';
  const beforeModel=await frame.locator('#lesson [data-model]').count()?await modelSignature(frame):'';
  await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();await page.mouse.move(screen.x,screen.y,{steps:5});await page.mouse.up();
  await page.waitForTimeout(80);
  if(await page.evaluate(()=>!!document.body.dataset.error))continue;
  const afterText=await observable.isVisible()?String(await observable.textContent()||'').trim():'',afterState=await reportedParameters(page,parameters);
  const afterModel=await frame.locator('#lesson [data-model]').count()?await modelSignature(frame):'';
  if(afterText!==beforeText&&afterText.includes(check.text)&&JSON.stringify(afterState)!==JSON.stringify(beforeState)&&beforeModel&&afterModel!==beforeModel){check.x=Math.round(local.x*100)/100;check.y=Math.round(local.y*100)/100;return true}
 }
 await reset();return false;
}

async function verifyControlContract(page:any,frame:any,module:CoursewareModule,parameters:any,tiling=false,sourceContract=false,externalVisualChanged=false){
 type ControlInfo={key:string;value:string;tag:string;type:string;min:string;max:string};
 const reset=async()=>{await page.evaluate(({html}:{html:string})=>{delete document.body.dataset.ready;delete document.body.dataset.error;delete document.body.dataset.state;document.querySelector('iframe')!.srcdoc=html},{html:sandboxDocument(module,parameters,'validation123456')});await page.waitForFunction(()=>document.body.dataset.ready==='true'||!!document.body.dataset.error,{},{timeout:7000});const error=await page.evaluate(()=>document.body.dataset.error);if(error)throw Error(error)};
 const checkInputs=async():Promise<ControlInfo[]>=>{
  const state=await reportedParameters(page,parameters);
  const controls=await frame.locator('#lesson [data-input]').evaluateAll((els:Element[])=>els.filter(el=>{const b=el.getBoundingClientRect();return b.width>0&&b.height>0}).map(el=>({key:el.getAttribute('data-input')||'',value:(el as HTMLInputElement).value,tag:el.tagName,type:(el as HTMLInputElement).type,min:(el as HTMLInputElement).min,max:(el as HTMLInputElement).max})));
  for(const control of controls){if(!Object.hasOwn(parameters,control.key))continue;const shown=Number(control.value);if(!Number.isFinite(shown)||Math.abs(shown-state[control.key]!)>1e-8)throw Error('操作控件与可信状态不同步：'+control.key+'。请让滑条、按钮和画面都使用同一个状态，并在每次操作后重新渲染控件值。');if(sourceContract){const readings=await frame.locator('#lesson [data-state-value]').evaluateAll((els:Element[],key:string)=>els.filter(el=>el.getAttribute('data-state-value')===key&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0).map(el=>(el.textContent||'').trim()),control.key);if(!readings.length||!readings.some((reading:string)=>{const match=reading.match(/[-+]?(?:\d+(?:\.\d+)?|\.\d+)/);return !!match&&Math.abs(Number(match[0])-shown)<1e-8}))throw Error('可见参数读数与可信状态不同步或缺少data-state-value标记：'+control.key)}}
  return controls;
 };
 const checkProgress=async()=>{
  const readings=await frame.locator('#lesson [data-progress-items]').evaluateAll((els:Element[])=>els.filter(el=>{const b=el.getBoundingClientRect();return b.width>0&&b.height>0}).map(el=>({selector:el.getAttribute('data-progress-items')||'',text:(el.textContent||'').trim()})));
  const counts:number[]=[];
  for(const reading of readings){let count:number;try{count=await frame.locator(reading.selector).evaluateAll((els:Element[])=>els.filter(el=>{const b=el.getBoundingClientRect(),s=getComputedStyle(el);return b.width>0&&b.height>0&&s.display!=='none'&&s.visibility!=='hidden'}).length)}catch{throw Error('进度读数的图形选择器无效：'+reading.selector)}if(!/^\d+$/.test(reading.text)||Number(reading.text)!==count)throw Error('进度读数与实际可见图形数量不同步：'+reading.selector);counts.push(count)}
  const controls=await checkInputs(),local=controls.filter(control=>!Object.hasOwn(parameters,control.key)&&control.tag==='INPUT'&&['range','number'].includes(control.type));
  if(counts.length===1&&local.length===1&&Number(local[0]!.value)!==counts[0])throw Error('进度滑条与实际可见图形数量不同步：'+local[0]!.key+'。滑条、铺设按钮和画面必须共用同一进度状态。');
  return counts;
 };
 const reference=async()=>{
  const region=frame.locator('#lesson [data-reference-region]').first();
  if(!await region.count())throw Error('固定参照区域缺少data-reference-region标记，无法核对对象尺寸变化时地面是否保持不变');
  return region.evaluate((el:SVGRectElement)=>{const svg=el.ownerSVGElement,view=svg?.viewBox.baseVal;return [Number(el.getAttribute('x')),Number(el.getAttribute('y')),Number(el.getAttribute('width')),Number(el.getAttribute('height')),view?.x,view?.y,view?.width,view?.height]});
 };
 await reset();let controls=await checkInputs();await checkProgress();let visualChanged=false;
 if(sourceContract&&!await frame.locator('#lesson [data-model]').count())throw Error('主模型缺少可见的data-model标记，无法独立核对图形状态变化');
 if(tiling){if(!await frame.locator('#lesson [data-tiling-slot]').count())throw Error('铺设课件缺少可见的未铺设分块轮廓');if(!await frame.locator('#lesson [data-progress-items]').count())throw Error('铺设课件缺少与实际图形绑定的进度读数');if(!await frame.locator('#lesson [data-object-size-input]').count())throw Error('铺设课件缺少对象尺寸控件标记data-object-size-input');await reference()}
 for(const control of controls){
  const bound=parameters[control.key];if(!bound||!['INPUT','SELECT'].includes(control.tag))continue;
  let candidate=Number(control.value)===bound.max?bound.min:bound.max;
  if(control.tag==='SELECT'){
   const options=await frame.locator(`[data-input="${control.key}"] option`).evaluateAll((els:HTMLOptionElement[])=>els.map(el=>el.value));
   candidate=Number(options.find((value:string)=>value!==control.value&&Number.isFinite(Number(value))&&Number(value)>=bound.min&&Number(value)<=bound.max));
  }
  if(!Number.isFinite(candidate)||candidate===Number(control.value))continue;
  const target=frame.locator(`[data-input="${control.key}"]`).first();const before=await frame.locator('#lesson').innerHTML(),visualBefore=sourceContract?await modelSignature(frame):null;
  const objectSize=tiling&&await target.getAttribute('data-object-size-input')!==null,referenceBefore=objectSize?await reference():null;
  if(control.tag==='SELECT')await target.selectOption(String(candidate));else await target.evaluate((el:HTMLInputElement,value:string)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}))},String(candidate));
  try{await page.waitForFunction(({key,value}:{key:string;value:number})=>{try{return JSON.parse(document.body.dataset.state||'{}')[key]===value}catch{return false}},{key:control.key,value:candidate},{timeout:1600})}catch{throw Error('操作控件没有更新可信状态：'+control.key)}
  if(await frame.locator('#lesson').innerHTML()===before)throw Error('操作控件没有更新画面：'+control.key);
  if(visualBefore!==null&&await modelSignature(frame)!==visualBefore)visualChanged=true;
  if(referenceBefore&&JSON.stringify(await reference())!==JSON.stringify(referenceBefore))throw Error('对象尺寸变化改变了固定参照区域或画布：'+control.key+'。地面尺寸只能由地面控件改变，砖块尺寸只能改变分块布局。');
  await checkInputs();await checkProgress();
  const runtimeError=await page.evaluate(()=>document.body.dataset.error);if(runtimeError)throw Error(runtimeError);
  await reset();controls=await checkInputs();
 }
 // A local progress slider may be intentionally excluded from graded numeric
 // parameters. Its value still has to drive the actual visible item count.
 const localProgress=controls.filter(control=>!Object.hasOwn(parameters,control.key)&&control.tag==='INPUT'&&['range','number'].includes(control.type));
 if(localProgress.length===1&&await frame.locator('#lesson [data-progress-items]').count()===1){
  const control=localProgress[0]!,min=Number(control.min),max=Number(control.max),current=Number(control.value),candidate=current===max?min:max;
  if(Number.isFinite(candidate)&&candidate!==current){const target=frame.locator(`[data-input="${control.key}"]`).first();await target.evaluate((el:HTMLInputElement,value:string)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}))},String(candidate));await page.waitForTimeout(80);const counts=await checkProgress();if(counts[0]!==candidate)throw Error('进度滑条没有驱动画面中的实际数量：'+control.key);await reset()}
 }
 const actions=await frame.locator('#lesson button[data-action]').evaluateAll((els:HTMLButtonElement[])=>[...new Set(els.filter(el=>{const b=el.getBoundingClientRect();return b.width>0&&b.height>0}).map(el=>el.dataset.action||'').filter(Boolean))].slice(0,16));
 for(const action of actions){const target=frame.locator(`#lesson button[data-action="${action}"]`).first();if(!await target.count()||await target.isDisabled())continue;const visualBefore=sourceContract?await modelSignature(frame):null;await target.click();await page.waitForTimeout(80);await checkInputs();await checkProgress();if(visualBefore!==null&&await modelSignature(frame)!==visualBefore)visualChanged=true;const runtimeError=await page.evaluate(()=>document.body.dataset.error);if(runtimeError)throw Error(runtimeError)}
 if(sourceContract&&!visualChanged&&!externalVisualChanged)throw Error('操作只改变文字，主要教学图形或样式没有随可信状态变化');
}

async function verifySvgAtParameterMaxima(page:any,frame:any,parameters:any){
 if(!await frame.locator('#lesson svg').count())return;
 for(const [key,bound]of Object.entries(parameters).slice(0,12) as [string,any][]){
  if(!Number.isFinite(bound?.max)||!Number.isFinite(bound?.min)||bound.max<=bound.min)continue;
  const input=frame.locator(`[data-input="${key}"]`).first();if(!await input.count()||await input.isDisabled())continue;
  const tag=await input.evaluate((el:Element)=>el.tagName),type=await input.getAttribute('type');if(tag!=='SELECT'&&tag!=='INPUT'||tag==='INPUT'&&!['range','number'].includes(type||''))continue;
  if(tag==='SELECT'){if(!await input.locator(`option[value="${bound.max}"]`).count())continue;await input.selectOption(String(bound.max))}else await input.fill(String(bound.max));await input.dispatchEvent('input');
  await page.waitForFunction(({key,value}:{key:string;value:number})=>{try{return JSON.parse(document.body.dataset.state||'{}')[key]===value}catch{return false}},{key,value:bound.max},{timeout:2500});
  await verifySvgLegibility(frame,1080);
 }
}

async function verifySvgLegibility(frame:any,width:number){
 const issues:string[]=await frame.locator('#lesson svg').evaluateAll((svgs:SVGSVGElement[])=>{
  const result:string[]=[];
  for(const svg of svgs){if(svg.parentElement?.closest('svg'))continue;const bounds=svg.getBoundingClientRect();if(bounds.width<4||bounds.height<4)continue;const tolerance=Math.max(5,bounds.width*.012);
   const visible=(el:Element)=>{const style=getComputedStyle(el),box=el.getBoundingClientRect();return style.display!=='none'&&style.visibility!=='hidden'&&Number(style.opacity)>.01&&box.width>1&&box.height>1&&!el.closest('defs,clipPath,mask,symbol,[data-allow-clip]')};
   const shapes=[...svg.querySelectorAll('polygon,rect,circle,ellipse,text')].filter(visible);
   for(const el of shapes){const box=el.getBoundingClientRect();if(box.left<bounds.left-tolerance||box.top<bounds.top-tolerance||box.right>bounds.right+tolerance||box.bottom>bounds.bottom+tolerance){result.push('SVG图形或文字超出可见画布：'+el.tagName.toLowerCase()+(el.getAttribute('id')?'#'+el.getAttribute('id'):''));break}}
   const labels=[...svg.querySelectorAll('text')].filter(visible).filter(el=>(el.textContent||'').trim());
   for(let i=0;i<labels.length;i++){const a=labels[i]!.getBoundingClientRect();for(let j=i+1;j<labels.length;j++){const b=labels[j]!.getBoundingClientRect(),overlap=Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));if(overlap>Math.min(a.width*a.height,b.width*b.height)*.18){result.push('SVG文字标签互相重叠：'+(labels[i]!.textContent||'').trim().slice(0,16)+' / '+(labels[j]!.textContent||'').trim().slice(0,16));break}}if(result.length)break}
   if(result.length)break;
  }
  return result;
 });
 if(issues.length)throw Error('页面在'+width+'px宽度的图形可读性未通过：'+issues.join('；'));
}

type Point=[number,number];
type ProofGeometry={viewBox:{x:number;y:number;width:number;height:number};triangle:Point[]|null;squares:Record<string,Point[]|null>;labels:Record<string,{x:number;y:number;width:number;height:number}|null>};
function polygonArea(points:Point[]){return Math.abs(points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length]!;return sum+p[0]*q[1]-q[0]*p[1]},0))/2}
function closePoint(a:Point,b:Point,tolerance=0.5){return Math.hypot(a[0]-b[0],a[1]-b[1])<=tolerance}
function hasEdge(poly:Point[],a:Point,b:Point){return poly.some((p,i)=>closePoint(p,a)&&closePoint(poly[(i+1)%poly.length]!,b)||closePoint(p,b)&&closePoint(poly[(i+1)%poly.length]!,a))}
function positiveOverlap(a:Point[],b:Point[]){for(const poly of [a,b])for(let i=0;i<poly.length;i++){const p=poly[i]!,q=poly[(i+1)%poly.length]!,axis:Point=[q[1]-p[1],p[0]-q[0]],ap=a.map(v=>v[0]*axis[0]+v[1]*axis[1]),bp=b.map(v=>v[0]*axis[0]+v[1]*axis[1]);if(Math.min(...[Math.max(...ap),Math.max(...bp)])-Math.max(Math.min(...ap),Math.min(...bp))<=.25)return false}return true}
function insideConvex(point:Point,poly:Point[]){const crosses=poly.map((p,i)=>{const q=poly[(i+1)%poly.length]!;return(q[0]-p[0])*(point[1]-p[1])-(q[1]-p[1])*(point[0]-p[0])});return crosses.every(v=>v>=-1)||crosses.every(v=>v<=1)}
export function pythagorasGeometryIssue(data:ProofGeometry,a:number,b:number):string|null{
 const {viewBox,triangle,squares,labels}=data;
 if(!triangle||triangle.length!==3||['a','b','c'].some(key=>squares[key]?.length!==4||!labels[key]))return '勾股面积图需要一个直角三角形、三个独立正方形及各自标签；请用data-proof-triangle、data-proof-square和data-proof-label标记SVG图形';
 const polygons=[triangle,squares.a!,squares.b!,squares.c!];
 if(polygons.flat().some(([x,y])=>![x,y].every(Number.isFinite)||x<viewBox.x+2||y<viewBox.y+2||x>viewBox.x+viewBox.width-2||y>viewBox.y+viewBox.height-2))return '放大后正方形超出SVG可见画布；viewBox必须随当前边长完整包住三个正方形';
 for(const [key,poly]of Object.entries(squares) as [string,Point[]|null][]){if(!poly)continue;const edges=poly.map((p,i)=>{const q=poly[(i+1)%4]!;return [q[0]-p[0],q[1]-p[1]] as Point}),lengths=edges.map(v=>Math.hypot(...v)),size=Math.max(...lengths);if(!size||lengths.some(n=>Math.abs(n-size)>size*.015)||edges.some((v,i)=>{const w=edges[(i+1)%4]!;return Math.abs(v[0]*w[0]+v[1]*w[1])>size*size*.015}))return key+'²对应的图形不是正方形';}
 const right=triangle.findIndex((p,i)=>{const u=triangle[(i+1)%3]!,v=triangle[(i+2)%3]!,dot=(u[0]-p[0])*(v[0]-p[0])+(u[1]-p[1])*(v[1]-p[1]);return Math.abs(dot)<Math.pow(Math.max(a,b),2)*.02});
 if(right<0)return '勾股图中的三角形不是直角三角形';
 const R=triangle[right]!,P=triangle[(right+1)%3]!,Q=triangle[(right+2)%3]!;
 const legsAligned=hasEdge(squares.a!,R,P)&&hasEdge(squares.b!,R,Q)||hasEdge(squares.a!,R,Q)&&hasEdge(squares.b!,R,P);
 if(!legsAligned||!hasEdge(squares.c!,P,Q))return '三个正方形没有分别紧贴直角三角形的对应边';
 const ratio=polygonArea(squares.a!)/polygonArea(squares.b!);if(Math.abs(ratio-a*a/(b*b))>Math.max(.02,a*a/(b*b)*.02))return '直角边正方形面积与当前a、b读数不一致';
 if(Math.abs(polygonArea(squares.c!)-polygonArea(squares.a!)-polygonArea(squares.b!))>polygonArea(squares.c!)*.02)return '斜边正方形面积不等于两直角边正方形面积之和';
 for(let i=0;i<polygons.length;i++)for(let j=i+1;j<polygons.length;j++)if(positiveOverlap(polygons[i]!,polygons[j]!))return '三角形或正方形相互覆盖，无法清楚区分面积';
 for(const key of ['a','b','c']){const box=labels[key]!,poly=squares[key]!;if(![[box.x,box.y],[box.x+box.width,box.y],[box.x,box.y+box.height],[box.x+box.width,box.y+box.height]].every(point=>insideConvex(point as Point,poly)))return key+'²标签不在对应正方形内或被边界压住';}
 return null;
}
async function verifyPythagoras(page:any,frame:any,parameters:any){
 if(!parameters.a||!parameters.b)throw Error('勾股面积证明需声明直角边a、b两个可信参数');
 const states:[[number,number],[number,number],[number,number]]=[[parameters.a.default,parameters.b.default],[parameters.a.max,parameters.b.min],[parameters.a.max,parameters.b.max]];
 for(const [a,b]of states){
  for(const [key,value]of [['a',a],['b',b]] as const){const input=frame.locator(`[data-input="${key}"]`).first();if(!await input.count())throw Error('勾股面积图缺少可调整的直角边'+key);await input.fill(String(value));await input.dispatchEvent('input');await page.waitForFunction(({key,value}:{key:string;value:number})=>{try{return JSON.parse(document.body.dataset.state||'{}')[key]===value}catch{return false}},{key,value},{timeout:2500});}
  const svg=frame.locator('svg:has([data-proof-triangle])').first();if(!await svg.count())throw Error('勾股面积图缺少可验收的直角三角形SVG');
  const data:ProofGeometry=await svg.evaluate((root:SVGSVGElement)=>{const points=(selector:string)=>{const element=root.querySelector(selector) as SVGPolygonElement|null;return element?.points?Array.from({length:element.points.numberOfItems},(_,i)=>[element.points.getItem(i).x,element.points.getItem(i).y] as [number,number]):null};const label=(key:string)=>{const element=root.querySelector(`[data-proof-label="${key}"]`) as SVGGraphicsElement|null;if(!element)return null;const box=element.getBBox();return{x:box.x,y:box.y,width:box.width,height:box.height}};const view=root.viewBox.baseVal;return{viewBox:{x:view.x,y:view.y,width:view.width,height:view.height},triangle:points('[data-proof-triangle]'),squares:{a:points('[data-proof-square="a"]'),b:points('[data-proof-square="b"]'),c:points('[data-proof-square="c"]')},labels:{a:label('a'),b:label('b'),c:label('c')}}});
  const issue=pythagorasGeometryIssue(data,a,b);if(issue)throw Error(issue+'（当前边长 a='+a+'，b='+b+'）');
  await verifySvgLegibility(frame,1080);
 }
}

async function verifyClock(frame:any){
 const hand=frame.locator('[data-clock-hand="hour"]').first(),reading=frame.locator('[data-clock-time]').first();
 if(!await hand.count()||!await reading.count())throw Error('时分秒课程缺少时针或当前时分秒读数，不能只生成分秒');
 if(!await frame.locator('[data-clock-hand="minute"]').count()||!await frame.locator('[data-clock-hand="second"]').count())throw Error('时分秒课程需要三根可见指针');
 const control=frame.locator('button[data-action="hour"]').first();
 if(!await control.count())throw Error('时分秒课程缺少可操作的前进1时按钮');
 const before=String(await reading.textContent()),rotation=await hand.getAttribute('transform');
 await control.click();await reading.filter({hasNotText:before}).waitFor({state:'visible',timeout:2500});
 const after=String(await reading.textContent());
 if(!/时.*分.*秒/.test(after)||await hand.getAttribute('transform')===rotation)throw Error('前进1时后时针和时分秒读数没有同步变化');
}

function expressionUses(expr:Expr,key:string):boolean{return typeof expr==='number'?false:'var'in expr?expr.var===key:expr.args.some(part=>expressionUses(part,key))}
function readyFor(task:GraphicTask,state:Record<string,number>):boolean{return !task.ready||Object.entries(task.ready).every(([key,bounds])=>Number.isFinite(state[key])&&state[key]!>=bounds.min&&state[key]!<=bounds.max)}
function visibleResult(text:string):number|null{const tokens=text.replace(/[²³]/g,'').match(/[-+]?(?:\d+(?:\.\d+)?|\.\d+)/g);return tokens?.length?Number(tokens.at(-1)):null}
async function reportedParameters(page:any,parameters:any):Promise<Record<string,number>>{
 const reported=await page.evaluate(()=>{try{return JSON.parse(document.body.dataset.state||'{}')}catch{return {}}});
 return Object.fromEntries(Object.entries(parameters).map(([name,p]:[string,any])=>[name,Number(reported[name]??p.default)]));
}
// A model-written expected string can be stale even when the interaction is
// correct. Accept the new visible value only if a declared state parameter
// changed and an independent graded expression computes exactly that value.
async function recoverObservedMathCheck(page:any,check:CoursewareModule['checks'][number],parameters:any,tasks:GraphicTask[],before:Record<string,number>,beforeText:string,afterText:string):Promise<boolean>{
 if(afterText===beforeText)return false;
 const shown=visibleResult(afterText);if(shown===null)return false;
 const after=await reportedParameters(page,parameters),changed=Object.keys(parameters).filter(key=>Number.isFinite(before[key])&&Number.isFinite(after[key])&&Math.abs(before[key]!-after[key]!)>1e-8);
 if(!changed.length)return false;
 const proved=tasks.some(task=>{if(task.kind!=='number'||!changed.some(key=>expressionUses(task.value,key))||!readyFor(task,after))return false;try{const previous=evalExpr(task.value,before),current=evalExpr(task.value,after);return Math.abs(current-previous)>1e-8&&Math.abs(current-shown)<=Math.max(1e-6,Math.abs(current)*1e-4)}catch{return false}});
 if(!proved)return false;check.text=afterText.slice(0,200);return true;
}
// A decrement/reset check at its empty boundary proves nothing. Try a legal
// input setup, then accept the action only when the changed visible result
// matches an independently evaluated graded expression. Save the setup so a
// second clean browser run exercises the same meaningful sequence.
async function recoverBoundaryActionCheck(page:any,frame:any,check:CoursewareModule['checks'][number],parameters:any,tasks:GraphicTask[]):Promise<boolean>{
 for(const [key,bound] of Object.entries(parameters) as [string,any][]){
  if(!tasks.some(task=>task.kind==='number'&&expressionUses(task.value,key)))continue;
  const input=frame.locator(`[data-input="${key}"]`).first();if(!await input.count()||await input.isDisabled())continue;
  const tag=await input.evaluate((el:Element)=>el.tagName),type=await input.getAttribute('type');if(tag!=='SELECT'&&(!['range','number'].includes(type||'')||tag!=='INPUT'))continue;
  const initial=(await reportedParameters(page,parameters))[key];
  const candidates=[bound.max,bound.min,Math.round((bound.min+bound.max)/2)].filter((value,i,all)=>Number.isFinite(value)&&value!==initial&&all.indexOf(value)===i);
  for(const value of candidates){
   try{
    if(tag==='SELECT'){if(!await input.locator(`option[value="${value}"]`).count())continue;await input.selectOption(String(value))}
    else await input.evaluate((el:HTMLInputElement,value:string)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}))},String(value));
    await page.waitForFunction(({key,value}:{key:string;value:number})=>{try{return JSON.parse(document.body.dataset.state||'{}')[key]===value}catch{return false}},{key,value},{timeout:1200});
    const before=await reportedParameters(page,parameters),beforeText=String(await frame.locator(check.expect).first().textContent()||'').trim(),action=frame.locator(check.target).first();
    if(!await action.count()||await action.isDisabled())continue;
    await action.click();let afterText=beforeText;for(let attempt=0;attempt<12&&afterText===beforeText;attempt++){await page.waitForTimeout(50);afterText=String(await frame.locator(check.expect).first().textContent()||'').trim()}
    if(await recoverObservedMathCheck(page,check,parameters,tasks,before,beforeText,afterText)){check.setup=[{action:'input',target:`[data-input="${key}"]`,value:String(value)}];return true}
   }catch{/* A setup without independent numeric evidence is not accepted. */}
  }
 }
 return false;
}
// Repair only a no-op input check, never the lesson itself. The alternative
// input must update a declared parameter and its visible result must agree
// with an independently evaluated learning-task expression.
async function recoverNoopInputCheck(page:any,frame:any,check:CoursewareModule['checks'][number],parameters:any,tasks:GraphicTask[],beforeText:string):Promise<string|null>{
 if(check.action!=='input')return null;
 const target=frame.locator(check.target).first(),key=await target.getAttribute('data-input');
 const bound=key&&parameters[key];if(!key||!bound||!Number.isFinite(bound.min)||!Number.isFinite(bound.max))return null;
 const applicable=tasks.filter(task=>task.kind==='number'&&expressionUses(task.value,key));if(!applicable.length)return null;
 const reported=await page.evaluate(()=>{try{return JSON.parse(document.body.dataset.state||'{}')}catch{return {}}});
 const state=Object.fromEntries(Object.entries(parameters).map(([name,p]:[string,any])=>[name,Number(reported[name]??p.default)])) as Record<string,number>;
 const current=state[key]!,candidates=[current+1,current-1,bound.max,bound.min,Math.round((bound.min+bound.max)/2)]
  .filter((value,i,all)=>Number.isFinite(value)&&value>=bound.min&&value<=bound.max&&value!==current&&all.indexOf(value)===i).slice(0,5);
 for(const value of candidates){
  const trial={...state,[key]:value};
  const expected=applicable.flatMap(task=>{if(!readyFor(task,trial))return [];try{const before=evalExpr(task.value,state),after=evalExpr(task.value,trial);return Number.isFinite(after)&&Math.abs(after-before)>1e-8?[after]:[]}catch{return []}});
  if(!expected.length)continue;
  try{
   await target.evaluate((el:HTMLInputElement,value:string)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}))},String(value));
   await page.waitForFunction(({key,value}:{key:string;value:number})=>{try{return JSON.parse(document.body.dataset.state||'{}')[key]===value}catch{return false}},{key,value},{timeout:900});
   let actual=beforeText;for(let attempt=0;attempt<10&&actual===beforeText;attempt++){await page.waitForTimeout(50);actual=String(await frame.locator(check.expect).first().textContent()||'').trim()}
   const shown=visibleResult(actual);
   if(actual!==beforeText&&shown!==null&&expected.some(v=>Math.abs(v-shown)<=Math.max(1e-6,Math.abs(v)*1e-4))){check.value=String(value);check.text=actual.slice(0,200);return actual}
  }catch{/* Try the next legal input; no evidence means the check stays failed. */}
 }
 return null;
}

async function verifyRotation(page:any,frame:any){
 const disc=frame.locator('[data-motion]').first();if(!await disc.count())throw Error('转盘缺少可旋转对象data-motion，不能只更新次数和频率');
 const button=frame.locator('button[data-action]').filter({hasText:/转动一次|旋转一次|转一次|开始转动|抽取一次/}).first();if(!await button.count())throw Error('转盘需要可实际点击的单次转动入口');
 await button.click();let before:string|null=null;
 for(let i=0;i<25;i++){before=await disc.evaluate((el:Element)=>el.getAnimations().some(a=>a.playState==='running')?getComputedStyle(el).transform:null);if(before)break;await page.waitForTimeout(40)}
 if(!before)throw Error('点击转动没有启动可见旋转动画，不能仅更新统计文字');
 await page.waitForTimeout(90);const after=await disc.evaluate((el:Element)=>getComputedStyle(el).transform);if(after===before)throw Error('转盘动画没有改变实际旋转角度');
 let stopped=false;for(let i=0;i<150;i++){if(!await disc.evaluate((el:Element)=>el.getAnimations().some(a=>a.playState==='running'))){stopped=true;break}await page.waitForTimeout(40)}
 if(!stopped)throw Error('转盘动画没有在有限时间内停止');
 const wheel=frame.locator('[data-wheel-frame]').first();
 if(await wheel.count()){
  for(let i=0;i<150&&await wheel.getAttribute('aria-busy')==='true';i++)await page.waitForTimeout(40);
  if(await wheel.getAttribute('aria-busy')==='true')throw Error('转盘停止后仍未完成当前抽样');
  const actual=await wheel.evaluate((root:Element)=>{
   const b=root.getBoundingClientRect(),point=new DOMPoint(b.x+b.width/2,b.y+b.height*.2);
   const parts=[...root.querySelectorAll('[data-wheel-sector],[data-wheel-color]')].reverse();let sector:string|null=null;
   for(const part of parts as SVGGeometryElement[]){if(typeof part.isPointInFill!=='function')continue;const matrix=part.getScreenCTM();if(matrix&&part.isPointInFill(point.matrixTransform(matrix.inverse()))){sector=part.getAttribute('data-wheel-sector')||part.getAttribute('data-wheel-color');break}}
   return {marked:parts.length,sector,result:root.closest('#lesson')?.querySelector('[data-wheel-result]')?.getAttribute('data-wheel-result')};
  });
  if(actual.marked&&(!actual.sector||actual.sector!==actual.result))throw Error('转盘停止后的实际扇区与公布结果不一致：'+JSON.stringify(actual)+'。保留同一抽样结果，重绘时使用真实旋转角度，不要使用扇区宽度覆盖转角。');
 }
}

// Independent count-boundary checks supplement AI-written readout-only checks.
async function verifyFractionBoundaries(page:any,frame:any,parameters:any){
 const candidates=Object.entries(parameters).filter(([key,p]:[string,any])=>p.min<=1&&p.max>=1&&/pieces|parts|slices|people|份数|等份|人数/i.test(key+' '+(p.label||''))&&!/eaten|taken|remaining|removed|吃|取出|剩余|拿走/i.test(key+' '+(p.label||'')));
 let checks=0;
 for(const [key,p] of candidates as [string,any][]){
  const target=frame.locator('[data-input="'+key+'"]').first();if(!await target.count())continue;
  for(const value of [...new Set([1,...(p.max>=2?[2]:[]),Math.floor(p.max)])]){
   if(value<p.min||value>p.max)continue;
   if(await target.evaluate((el:Element)=>el.tagName==='SELECT'))await target.selectOption(String(value));else await target.fill(String(value));
   await target.dispatchEvent('input');
   await page.waitForFunction(({key,value}:{key:string;value:number})=>JSON.parse(document.body.dataset.state||'{}')[key]===value,{key,value},{timeout:2500});
   // Some modules render partitions only after an explicit split/share action.
   const action=frame.locator('[data-action]').filter({hasText:/^(?:切蛋糕|切披萨|切分|切一切|平均分|分一分|分配|开始切分)$/}).first();if(await action.count())await action.click();
   await frame.locator('#lesson').evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const paths=await frame.locator('svg path').evaluateAll((els:Element[])=>els.filter(el=>getComputedStyle(el).fill!=='none'&&getComputedStyle(el).display!=='none').map(el=>el.getAttribute('d')||''));
   if(paths.some((d:string)=>coursewareMath().collapsedSector(d)))throw Error('等分图形在'+value+'份时退化为直线：完整一份必须画完整圆形；请用Studio.math.sectorPath并覆盖1、2和最大份数的真实图形。');
   if(await page.evaluate(()=>document.body.dataset.error))throw Error(await page.evaluate(()=>document.body.dataset.error));
   checks++;
  }
 }
 return checks;
}

export function verifyLeverEvidence(data:any){
 const {forces,arms,torques,left,right,pivot}=data;
 if(![...forces,...arms,...torques,left.x,left.y,right.x,right.y,pivot.x,pivot.y].every(Number.isFinite)||Math.min(...forces,...arms)<0)throw Error('杠杆读数或图形坐标无效');
 const errors=data.rounding||{};
 if(torques.some((v:number,i:number)=>{const f=errors.force?.[i]||0,l=errors.arm?.[i]||0,t=errors.torque?.[i]||0;return Math.abs(v-forces[i]*arms[i])>Math.max(.06,Math.abs(forces[i])*l+Math.abs(arms[i])*f+f*l+t+.01)}))throw Error('杠杆力矩读数与力×力臂不一致：'+JSON.stringify({forces,arms,torques}));
 if(left.x>pivot.x+1||right.x<pivot.x-1)throw Error('支点越过了左右重物');
 const diff=torques[0]-torques[1],dy=left.y-right.y;
 if(Math.abs(diff)>.1&&(diff>0?dy<=0:dy>=0))throw Error('杠杆倾斜方向与力矩不一致：力矩较大的一侧必须下沉');
 if(Math.abs(diff)<.01&&Math.abs(dy)>1)throw Error('两侧力矩相等时杠杆应水平');
}
async function verifyPhysics(frame:any,required:boolean){
 if(!required)return;
 const root=frame.locator('[data-math-model="lever"]').first();if(!await root.count())throw Error('杠杆需要可核算标记：data-math-model="lever"，data-force/arm/torque="left|right"，可见circle data-end="left|right"及circle data-pivot');
 const data=await root.evaluate((el:Element)=>{
  const nodes=(name:string)=>['left','right'].map(side=>el.querySelector('[data-'+name+'="'+side+'"]'));
  const number=(node:Element|null)=>Number(node?.textContent?.match(/[-+]?\d+(?:\.\d+)?/)?.[0]);
  const rounding=(node:Element|null)=>{const text=node?.textContent?.match(/[-+]?\d+(?:\.\d+)?/)?.[0]||'',digits=text.split('.')[1]?.length||0;return Math.pow(10,-digits)/2};
  const point=(node:any)=>{if(!node||node.tagName.toLowerCase()!=='circle')return {x:NaN,y:NaN};const svg=node.ownerSVGElement,p=svg.createSVGPoint();p.x=Number(node.getAttribute('cx'));p.y=Number(node.getAttribute('cy'));const q=p.matrixTransform(node.getScreenCTM());return {x:q.x,y:q.y}};
  return {forces:nodes('force').map(number),arms:nodes('arm').map(number),torques:nodes('torque').map(number),rounding:{force:nodes('force').map(rounding),arm:nodes('arm').map(rounding),torque:nodes('torque').map(rounding)},units:nodes('torque').map(n=>n?.textContent||''),left:point(nodes('end')[0]),right:point(nodes('end')[1]),pivot:point(el.querySelector('circle[data-pivot]'))};
 });
 if(data.units.some((s:string)=>!/N\s*[·⋅*×.]?\s*m/.test(s)))throw Error('力矩必须使用N·m，不能把质量×力臂写作力矩');
 verifyLeverEvidence(data);
}

export function angleSector(d:string){
 const tokens=d.match(/[MLAZ]|[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?/gi)||[];
 if(tokens.length!==15||tokens[0]!=='M'||tokens[3]!=='L'||tokens[6]!=='A'||tokens[14]!=='Z')throw Error('拼角必须是可核算的圆扇形路径');
 const [cx,cy,sx,sy,rx,ry,rotation,large,sweep,ex,ey]=[1,2,4,5,7,8,9,10,11,12,13].map(i=>Number(tokens[i]));
 return {cx,cy,sx,sy,rx,ry,rotation,large,sweep,ex,ey};
}
async function verifyMathematics(frame:any,required:{triangle?:boolean},previousAngles?:number[]){
 let roots=frame.locator('[data-math-model="triangle"]'),count=await roots.count();
 if((required.triangle||previousAngles)&&!count&&await frame.locator('circle[data-vertex]').count()===3&&await frame.locator('[data-angle]').count()===3){roots=frame.locator('#lesson');count=1;}
 if(required.triangle&&!count)throw Error('三角形内角模型缺少独立数学验收标记：容器data-math-model="triangle"，三个circle顶点data-vertex="A|B|C"，可见角度data-angle="A|B|C"，角度和data-angle-sum。');
 let angles:number[]|undefined;
 for(let i=0;i<count;i++){
  const actual=await roots.nth(i).evaluate((root:Element)=>{
   const number=(el:Element|null)=>Number(el?.textContent?.match(/[-+]?\d+(?:\.\d+)?/)?.[0]);
   const vertices=[...root.querySelectorAll('circle[data-vertex]')];
   return {points:vertices.map(el=>[Number(el.getAttribute('cx')),Number(el.getAttribute('cy'))]),angles:vertices.map(el=>number([...root.querySelectorAll('[data-angle]')].find(x=>x.getAttribute('data-angle')===el.getAttribute('data-vertex'))||null)),sum:number(root.querySelector('[data-angle-sum]'))};
  });
  if(!required.triangle&&!actual.points.length)continue;
  const expected=coursewareMath().triangle(actual.points);
  if(!expected||actual.angles.some((v:number,j:number)=>!Number.isFinite(v)||Math.abs(v-expected.angles[j]!)>0.2)||!Number.isFinite(actual.sum)||Math.abs(actual.sum-180)>0.3)throw Error('实际顶点坐标与显示的内角不一致：'+JSON.stringify({actual,expected}));
  angles=expected.angles;
 }
 if(previousAngles&&!count){
  const paths=await frame.locator('path[data-angle-piece]').evaluateAll((els:Element[])=>els.map(el=>({id:el.getAttribute('data-angle-piece'),d:el.getAttribute('d')||''})));
  if(paths.length!==3||new Set(paths.map((p:any)=>p.id)).size!==3)throw Error('拼角解释缺少按当前三角形绘制的三个扇形，不能用固定图代替当前内角');
  const pieces=paths.map((p:any)=>({...angleSector(p.d),index:['A','B','C'].indexOf(p.id)}));
  for(let i=0;i<3;i++){
   const p=pieces[i],q=pieces[(i+1)%3],n=(v:number)=>Math.abs(v)<.01;
   if(p.index<0||p.rx<=0||Math.abs(p.rx-p.ry)>.1||p.rotation!==0||p.large!==0||p.sweep!==1||!n(p.cx-q.cx)||!n(p.cy-q.cy)||Math.abs(p.rx-q.rx)>.1)throw Error('拼角的圆心、半径或方向不一致');
   const radius=Math.hypot(p.sx-p.cx,p.sy-p.cy),endRadius=Math.hypot(p.ex-p.cx,p.ey-p.cy);
   const start=Math.atan2(p.sy-p.cy,p.sx-p.cx),end=Math.atan2(p.ey-p.cy,p.ex-p.cx),degrees=((end-start+Math.PI*2)%(Math.PI*2))*180/Math.PI;
   if(Math.abs(radius-p.rx)>.2||Math.abs(endRadius-p.rx)>.2||Math.abs(degrees-previousAngles[p.index]!)>.3)throw Error('拼角路径的实际角度与当前三角形不一致');
   if(i<2&&Math.hypot(p.ex-q.sx,p.ey-q.sy)>.3)throw Error('拼角扇形没有依次相邻');
  }
 }
 return angles;
}
