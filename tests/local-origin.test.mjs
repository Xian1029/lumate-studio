import test from 'node:test';
import assert from 'node:assert/strict';
import {validUrl} from '../build/integration.js';
test('本机 HTTP 特例必须显式登记，不能放行远端、凭证或脚本 URL',()=>{
 const old=process.env.INTEGRATION_LOCAL_BROWSER_ORIGINS;
 try{
  delete process.env.INTEGRATION_LOCAL_BROWSER_ORIGINS;
  assert.equal(validUrl('http://127.0.0.1:3003/studio-return','lumate_integration'),false);
  process.env.INTEGRATION_LOCAL_BROWSER_ORIGINS='http://127.0.0.1:3003,http://remote.example';
  assert.equal(validUrl('http://127.0.0.1:3003/studio-return','lumate_integration'),true);
  assert.equal(validUrl('http://127.0.0.1:3004/studio-return','lumate_integration'),false);
  assert.equal(validUrl('http://remote.example/studio-return','lumate_integration'),false);
  assert.equal(validUrl('http://user:pass@127.0.0.1:3003/','lumate_integration'),false);
  assert.equal(validUrl('javascript:alert(1)','lumate_integration'),false);
  assert.equal(validUrl('https://combined_gateway:4443/results','lumate_integration'),true);
 }finally{if(old===undefined)delete process.env.INTEGRATION_LOCAL_BROWSER_ORIGINS;else process.env.INTEGRATION_LOCAL_BROWSER_ORIGINS=old}
});
