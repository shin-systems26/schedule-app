import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeTemplate,matchTemplate,cleanWeekly} from '../weekly-template.js';
import {newDraft,addException,expandDay} from '../response-model.js';
test('only weekly settings are saved, not names, event dates or exceptions',()=>{
 const draft=newDraft();draft.weekly['1_class1']='no';addException(draft,['2026-11-30'],{date:'2026-11-30',start:540,end:570,answer:'yes'});
 const saved=makeTemplate([{id:'one',title:'オンラインでやる場合'}],new Map([['one',draft]]));
 assert.deepEqual(saved,{version:1,groups:[{title:'オンラインでやる場合',weekly:{'1_class1':'no'}}]});
 const matches=matchTemplate(saved,[{id:'new-id',title:'オンラインでやる場合'}]);
 const next=newDraft();next.weekly=matches.get('new-id');assert.equal(expandDay(next,'2026-12-07')[6],'no');
 next.weekly['1_class1']='yes';assert.equal(saved.groups[0].weekly['1_class1'],'no');
});
test('unknown, ambiguous, or changed questions are not silently matched by index or ID',()=>{
 const t={version:1,groups:[{title:'対面でやる場合',weekly:{'1_class1':'yes'}}]};
 assert.equal(matchTemplate(t,[{id:'same',title:'オンラインでやる場合'}]).size,0);
 t.groups=[{title:'オンライン',weekly:{}},{title:'オンラインでやる場合',weekly:{}}];
 assert.equal(matchTemplate(t,[{id:'a',title:'オンライン'}]).size,0);
 assert.equal(matchTemplate({version:1,groups:[t.groups[0]]},[{id:'a',title:'オンライン'},{id:'b',title:'オンライン'}]).size,0);
});
test('template validates values and only accepts known weekly cells',()=>{
 assert.throws(()=>cleanWeekly({'1_class1':'unexpected'}));assert.throws(()=>matchTemplate({version:2,groups:[]},[]));
 assert.deepEqual(cleanWeekly({'1_class1':'yes','1_afternoon':'no','6_class1':'no'}),{'1_class1':'yes'});
});
test('loading weekly pattern preserves current event exceptions and supports undo snapshots',()=>{
 const d=newDraft();d.weekly['1_class1']='yes';addException(d,['2026-11-30'],{date:'2026-11-30',start:540,end:570,answer:'maybe'});
 const before=structuredClone(d);d.weekly=cleanWeekly({'1_class1':'no'});
 assert.equal(expandDay(d,'2026-11-30')[6],'maybe');assert.equal(expandDay(d,'2026-11-30')[9],'no');
 assert.equal(expandDay(before,'2026-11-30')[9],'yes');
});
