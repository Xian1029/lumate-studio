import test from 'node:test';
import assert from 'node:assert/strict';
import {launchOriginAllowed} from '../build/integration.js';

test('public HTTPS origin works behind an HTTP gateway',()=>{
  assert.equal(launchOriginAllowed('https://lumate-studio.zanggekeji.cn','http','lumate-studio.zanggekeji.cn','https://lumate-studio.zanggekeji.cn'),true);
});

test('other, missing, and malformed origins are rejected',()=>{
  const publicUrl='https://lumate-studio.zanggekeji.cn';
  assert.equal(launchOriginAllowed('https://evil.example','http','lumate-studio.zanggekeji.cn',publicUrl),false);
  assert.equal(launchOriginAllowed(undefined,'http','lumate-studio.zanggekeji.cn',publicUrl),false);
  assert.equal(launchOriginAllowed('https://lumate-studio.zanggekeji.cn','http','lumate-studio.zanggekeji.cn','bad-url'),false);
});

test('local deployments without a public URL retain same-origin behavior',()=>{
  assert.equal(launchOriginAllowed('http://127.0.0.1:4320','http','127.0.0.1:4320',''),true);
  assert.equal(launchOriginAllowed('https://evil.example','http','127.0.0.1:4320',''),false);
});
