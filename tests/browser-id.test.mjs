import test from 'node:test';
import assert from 'node:assert/strict';
import {randomFillSync} from 'node:crypto';
import {browserUUID} from '../dist/browser-id.js';

test('HTTP 环境没有 randomUUID 时仍生成有效且不同的 UUID',()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'crypto');
  Object.defineProperty(globalThis,'crypto',{configurable:true,value:{getRandomValues:bytes=>randomFillSync(bytes)}});
  try{
    const ids=Array.from({length:100},browserUUID);
    assert.equal(new Set(ids).size,ids.length);
    for(const id of ids)assert.match(id,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  }finally{
    if(original)Object.defineProperty(globalThis,'crypto',original);
    else delete globalThis.crypto;
  }
});
