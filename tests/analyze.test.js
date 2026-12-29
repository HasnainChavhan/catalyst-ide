import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSource, readWorkspace, MAX_SOURCE} from '../src/utils/analyzeSource.js';

test('parses source and counts nested functions without running code',()=>{
 const sentinel=globalThis.__CATALYST_TEST_SENTINEL;
 const result=analyzeSource("import x from 'some-module'; function a(){ const b=()=>{globalThis.__CATALYST_TEST_SENTINEL='executed'}; }",'javascript');
 assert.equal(result.ok,true);assert.equal(result.functions,2);assert.equal(result.imports,1);assert.equal(globalThis.__CATALYST_TEST_SENTINEL,sentinel);
});
test('reports syntax error',()=>{ const result=analyzeSource('const =','javascript');assert.equal(result.ok,false);assert.equal(result.line,1); });
test('supports TypeScript and JSON',()=>{assert.equal(analyzeSource('const x: number = 1','typescript').ok,true);assert.equal(analyzeSource('{"x":1}','json').ok,true);assert.equal(analyzeSource('{','json').ok,false);});
test('bounds source',()=>{assert.equal(analyzeSource('x'.repeat(MAX_SOURCE+1),'text').ok,false);});
test('ignores corrupt storage and strips bad tasks',()=>{const fallback={code:'',fileName:'',language:'text',tasks:[]};assert.equal(readWorkspace({getItem:()=>'{bad'},'k',fallback),fallback);const payload={...fallback,tasks:[{id:'1',title:'yes',done:false},{id:4,title:'bad',done:false}]};assert.equal(readWorkspace({getItem:()=>JSON.stringify(payload)},'k',fallback).tasks.length,1)});

import { parseBackup, loadLocal, newTaskId } from '../src/utils/analyzeSource.js';
const session = {fileName:'one.ts',language:'typescript',code:'const a: number = 1',tasks:[{id:'a',title:'Review',done:false}]};
test('backup restores only known fields and preserves tasks', () => {
  assert.deepEqual(parseBackup(JSON.stringify({...session,extra:123})),session);
});
test('restore rejects malformed data without silently dropping tasks', () => {
  for (const bad of ['{','null',' '.repeat(1000001),JSON.stringify({...session,tasks:[null]}),
                     JSON.stringify({...session,tasks:[...session.tasks,...session.tasks]})]) {
    assert.throws(()=>parseBackup(bad));
  }
});
test('storage unavailable at startup is recoverable', () => {
  assert.equal(loadLocal('key',session),session);
});

test('local recovery preserves both tasks with a shared ID and exports a restorable workspace', t => {
  t.mock.method(globalThis.crypto, 'randomUUID', () => '43');
  const tasks = [
    {id:'42', title:'Write tests', done:true},
    {id:'42', title:'Update docs', done:false},
    {id:'43', title:'Review', done:false}
  ];
  const saved = JSON.stringify({...session, tasks});
  const recovered = readWorkspace({getItem:()=>saved}, 'key', null);
  const [first, second, third] = recovered.tasks;
  assert.deepEqual(first, tasks[0]);
  assert.deepEqual(third, tasks[2]);
  assert.notEqual(second.id, first.id);
  assert.deepEqual(second, {...tasks[1], id:second.id});
  assert.deepEqual(parseBackup(JSON.stringify(recovered, null, 2)), recovered);
  assert.throws(()=>parseBackup(saved), /duplicate task/);
});

test('invalid local task IDs are repaired without accepting them in imported backups', () => {
  for (const id of ['', 'x'.repeat(121)]) {
    const saved = JSON.stringify({...session, tasks:[{...session.tasks[0], id}]});
    const recovered = readWorkspace({getItem:()=>saved}, 'key', null);
    assert.equal(recovered.tasks.length, 1);
    assert.deepEqual(parseBackup(JSON.stringify(recovered)), recovered);
    assert.throws(()=>parseBackup(saved), /Invalid or duplicate task/);
  }
});

test('new task IDs skip collisions even when the generator repeats', t => {
  t.mock.method(globalThis.crypto, 'randomUUID', () => 'same');
  const tasks = [{id:'same'}, {id:'same-1'}];
  const id = newTaskId(tasks);
  assert.ok(!tasks.some(task => task.id === id));
});
