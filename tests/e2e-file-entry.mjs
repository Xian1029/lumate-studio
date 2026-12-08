import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdir} from 'node:fs/promises';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const page=await browser.newPage({viewport:{width:1100,height:800}});
 await page.goto(pathToFileURL(resolve('dist/app.html')).href);
 await page.waitForURL('http://127.0.0.1:4317/',{timeout:10000});
 await page.locator('#cards .card').first().waitFor();
 assert.ok(await page.locator('#cards .card').count()>=3);
 await mkdir('test-artifacts',{recursive:true});
 await page.screenshot({path:'test-artifacts/file-entry-after.png',fullPage:true});
 console.log('PASS: 直接打开文件时自动进入本地服务，首页数据库资源可见');
}finally{await browser.close()}
