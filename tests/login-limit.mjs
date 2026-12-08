import assert from 'node:assert/strict';
const email=`missing-${crypto.randomUUID()}@example.test`;
for(let i=0;i<6;i++){const r=await fetch('http://127.0.0.1:4317/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'incorrect-test-only'})});assert.equal(r.status,i<5?401:429)}
console.log('PASS: 登录连续失败后返回 429');
