import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const page=await browser.newPage({viewport:{width:1280,height:800}});
const errors=[],responses=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
page.on('response',r=>{if(r.status()>=400)responses.push(`${r.status()} ${r.url()}`)});
try{
  const baseline=process.argv.includes('--baseline');
  if(baseline){const html=execFileSync('git',['show','50bf681:dist/app.html'],{encoding:'utf8'});await page.route('http://127.0.0.1:4317/',route=>route.fulfill({status:200,contentType:'text/html',body:html}))}
  await page.goto('http://127.0.0.1:4317/',{waitUntil:'networkidle'});
  await mkdir('test-artifacts',{recursive:true});
  await page.screenshot({path:`test-artifacts/v041-${baseline?'before':'after'}.png`,fullPage:true});
  console.log(JSON.stringify({title:await page.title(),mainText:(await page.locator('#view').innerText()).slice(0,500),mainBox:await page.locator('#view').boundingBox(),errors,responses}));
}finally{await browser.close()}
