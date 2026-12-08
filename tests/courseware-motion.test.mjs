import test from 'node:test';
import assert from 'node:assert/strict';
import {coursewareMath} from '../build/courseware-math.js';
import {verifyCoursewareModule} from '../build/courseware-validation.js';
import {sandboxDocument} from '../build/courseware-sandbox.js';
import {chromium} from 'playwright';
import {existsSync} from 'node:fs';
const math=coursewareMath();
test('按扇区权重抽样与固定顶部指针停位一致，零权重不可选',()=>{
 const weights=[1,2,0,1],counts=[0,0,0,0];
 for(let i=0;i<1000;i++){const r=(i+.5)/1000,s=math.wheelSpin(weights,r,123,2);counts[s.index]++;assert.ok(s.to>=123+720);const position=((360-s.to%360)%360)/360;const lo=weights.slice(0,s.index).reduce((a,b)=>a+b,0)/4,hi=lo+weights[s.index]/4;assert.ok(position>lo&&position<hi)}assert.deepEqual(counts,[250,500,0,250]);
 for(const r of [0,.5,.999999]){assert.equal(math.wheelSpin([0,1],r).index,1);assert.equal(math.wheelSpin([1,0],r).index,0)}
 for(const [w,r]of [[[0,0],.5],[[1,-1],.5],[[1],1],[[1],NaN]])assert.throws(()=>math.wheelSpin(w,r));
});
const parameters={trials:{min:0,max:200,default:0}};
function module(animated=true){return{id:'wheel',title:'转盘',goal:'转动转盘观察',html:'<div id="app"></div>',css:'svg{width:200px;height:200px}',js:`let busy=false,request=0,angle=0;function draw(){Studio.render('<svg data-motion="wheel" style="transform:rotate('+angle+'deg)" viewBox="0 0 200 200"><circle cx="100" cy="100" r="80" fill="purple"/><circle cx="100" cy="30" r="10" fill="white"/></svg><button data-action="spin" '+(busy?'disabled':'')+'>转动一次</button><button data-action="clear">清零</button><output id="count">'+Studio.state.trials+'</output>')}Studio.on('action',e=>{if(e.id==='clear'){busy=false;request=0;Studio.cancelAnimation('wheel');Studio.set({trials:0});draw();return}if(busy)return;${animated?"busy=true;draw();request=Studio.animate('wheel',angle,angle+800,300);":"Studio.set({trials:Studio.state.trials+1});draw();"}});Studio.on('animationend',e=>{if(e.request!==request||e.cancelled)return;busy=false;angle=e.to%360;Studio.set({trials:Studio.state.trials+1});draw()});draw();`,checks:[{action:'click',target:'[data-action=spin]',expect:'#count',text:'1'}]}}
test('真实浏览器验收旋转过程，不接受只更新计数的假转盘',async()=>{await verifyCoursewareModule(module(),parameters,{motion:true});await assert.rejects(()=>verifyCoursewareModule(module(false),parameters,{motion:true}),/没有启动可见旋转动画/)});
function landingModule(result){return{id:'wheel',title:'扇区停位校验',goal:'验证指针下扇区与公布结果一致',html:'<div id="app"></div>',css:'[data-wheel-frame]{width:200px;height:200px}svg{width:100%;height:100%}',js:`let angle=0,request=0;function draw(){Studio.render('<div data-wheel-frame aria-busy="false"><svg data-motion="wheel" style="transform:rotate('+angle+'deg)" viewBox="0 0 200 200"><circle data-wheel-color="red" cx="100" cy="100" r="80" fill="#e17055"/><path data-wheel-color="green" d="M100 100L100 20A80 80 0 0 1 100 180Z" fill="#00b894"/></svg><output data-wheel-result="${result}">'+Studio.state.trials+'</output></div><button data-action="spin">转动一次</button>')}Studio.on('action',()=>{request=Studio.animate('wheel',angle,angle+270,250)});Studio.on('animationend',e=>{if(e.request!==request||e.cancelled)return;angle=e.to;Studio.set({trials:Studio.state.trials+1});draw()});draw();`,checks:[{action:'click',target:'[data-action=spin]',expect:'output',text:'1'}]}}
test('拒绝停位后重绘角度与指针下扇区不一致的转盘',async()=>{await verifyCoursewareModule(landingModule('green'),parameters,{motion:true});await assert.rejects(()=>verifyCoursewareModule(landingModule('red'),parameters,{motion:true}),/实际扇区与公布结果不一致/)})
test('重绘取消旋转，旧完成事件不能修改清零后的结果',async()=>{
 const m=module();m.js=m.js.replace('angle+800,300','angle+800,1000');
 const executable=process.env.COURSEWARE_BROWSER_PATH||['/usr/bin/chromium-browser','/usr/bin/chromium','/Users/xian/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
 const browser=await chromium.launch({headless:true,...(executable?{executablePath:executable}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 try{const page=await browser.newPage({reducedMotion:'no-preference'});await page.setContent('<iframe sandbox="allow-scripts" style="width:800px;height:600px"></iframe>');await page.locator('iframe').evaluate((el,html)=>{el.srcdoc=html},sandboxDocument(m,parameters,'wheelcancel1234'));const frame=page.frameLocator('iframe');await frame.locator('#count').waitFor();await frame.locator('[data-action="spin"]').click();await page.waitForTimeout(80);await frame.locator('[data-action="clear"]').click();await page.waitForTimeout(1200);assert.equal((await frame.locator('#count').textContent()).trim(),'0');assert.doesNotMatch(await frame.locator('#runtime-status').textContent(),/暂时停止/);}finally{await browser.close()}
});
test('运动桥拒绝越界目标和非法动画参数，运行错误不能被读数检查掩盖',async()=>{
 for(const args of ["'outside',0,900,300","'wheel',0,Infinity,300","'wheel',0,900,999999"]){const m=module(false);m.js=m.js.replace('Studio.set({trials:Studio.state.trials+1});draw();','Studio.set({trials:Studio.state.trials+1});draw();Studio.animate('+args+');');await assert.rejects(()=>verifyCoursewareModule(m,parameters),/没有找到旋转对象|旋转动画参数无效/)}
});
