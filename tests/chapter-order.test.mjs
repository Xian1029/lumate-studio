import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=readFileSync(new URL('../dist/integration-ui.js',import.meta.url),'utf8');
const start=code.indexOf('  const showChapters=()=>{'),end=code.indexOf('  const loadCourse=',start);
function order(chapters){let result;vm.runInNewContext(code.slice(start,end)+'showChapters();',{courseData:{chapters},source:{value:'book.pdf'},chapter:{},fill:(_s,items)=>result=items,showPoints(){},selectedText(){}});return Array.from(result,x=>x.title)}
test('打乱的章与小节按教材编号排列，去除文件根节点',()=>{
 const items=['第六章 几何图形初步','4.1 整式','1.1 正数和负数','6.1 几何图形','第五章 一元一次方程','第一章 有理数'].map((title,i)=>({id:String(i),title,parent_id:'root'}));
 items.push({id:'root',title:'book.pdf',source_file:'book.pdf'});
 assert.deepEqual(order(items),['第一章 有理数','1.1 正数和负数','4.1 整式','第五章 一元一次方程','第六章 几何图形初步','6.1 几何图形']);
});
test('有明确排序字段时按实际顺序，保留父子关系',()=>{
 assert.deepEqual(order([{id:'b',title:'后章',source_file:'book.pdf',sort_order:2},{id:'a',title:'前章',source_file:'book.pdf',sort_order:1},{id:'c',title:'子节',parent_id:'a',sort_order:1}]),['前章','子节','后章']);
});
