import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {encryptSettings,decryptSettings} from '../build/ai-settings.js';
test('AI 设置使用认证加密，密钥不可从文件读取且篡改被拒绝',()=>{
 const key=randomBytes(32),config={apiKey:'fictional-test-secret',provider:'deepseek',model:'deepseek-chat',enabled:true,timeoutMs:20000,revision:1};
 const blob=encryptSettings(config,key);assert.equal(blob.includes(config.apiKey),false);assert.deepEqual(decryptSettings(blob,key),config);assert.throws(()=>decryptSettings(blob,randomBytes(32)));
 const changed=JSON.parse(blob);changed.data=Buffer.from('tampered').toString('base64');assert.throws(()=>decryptSettings(JSON.stringify(changed),key));
});
