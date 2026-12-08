import test from 'node:test';
import assert from 'node:assert/strict';
import {discoveryTrails,TRAIL_LIMIT,TRAIL_ENTRY_LIMIT} from '../app/src/discovery-trails.mjs';
import {createInitialState} from '../app/src/taste.mjs';
import {createViews} from '../app/public/views.js';
const day=Date.UTC(2026,11,7);
const event=(id,at,route='balanced',extra={})=>({id,at,route,action:'like',...extra});

test('trails split on path, UTC date and explicit search or challenge context',()=>{
  const h=[event('a',day-1),event('b',day),event('c',day+1,'balanced',{action:'pass'}),
    event('d',day+2,'balanced',{context:'search'}),event('e',day+3,'balanced',{context:'challenge'}),
    event('f',day+4),event('g',day+5,'explore')];
  const before=JSON.stringify(h);
  const r=discoveryTrails(h,[],{now:day+10});
  assert.equal(r.decisions,7);assert.equal(r.trailCount,6);
  assert.deepEqual(r.trails.map(t=>t.path),['explore','balanced','challenge','search','balanced','balanced']);
  assert.equal(r.trails[4].total,2);assert.equal(r.trails[4].passed,1);
  assert.equal(r.trails[4].date,'2026-12-07');assert.equal(r.trails[5].date,'2026-12-06');
  assert.equal(JSON.stringify(h),before);
});

test('missing/future dates do not establish continuity and non-decisions are ignored',()=>{
  const r=discoveryTrails([event('a',null),event('b',day+1),event('c',day,'invalid'),
    event('d',day,'balanced',{action:'skip'}),event('e',day,'invalid')],[],{now:day});
  assert.equal(r.decisions,4);assert.equal(r.undated,2);assert.equal(r.trailCount,3);
  assert.equal(r.trails[0].path,'legacy');assert.equal(r.trails[0].total,2);
  assert.ok(r.trails.slice(1).every(t=>t.date===null&&t.total===1));
});

test('trails bound visible groups and entries while retaining accurate totals',()=>{
  const h=Array.from({length:20},(_,i)=>event('day'+i,day-i*86400000,'balanced')).reverse();
  h.push(...Array.from({length:25},(_,i)=>event('extra'+i,day+i,'balanced')));
  const r=discoveryTrails(h,[],{now:day+100});
  assert.equal(r.decisions,45);assert.equal(r.trailCount,20);assert.equal(r.trails.length,TRAIL_LIMIT);
  assert.equal(r.trails[0].total,26);assert.equal(r.trails[0].entries.length,TRAIL_ENTRY_LIMIT);
  assert.equal(r.trails[0].omitted,21);
});

test('historical names win and missing metadata is not invented',()=>{
  const h=[event('a',day,'balanced',{title:'Original'}),event('b',day),event('c',day)];
  const r=discoveryTrails(h,[{id:'a',title:'Replacement',artist:'Recovered'},{id:'b',title:'Known'}],{now:day});
  assert.deepEqual(r.trails[0].entries.map(e=>[e.title,e.artist]),[['Original','Recovered'],['Known',null],[null,null]]);
  assert.equal(discoveryTrails([],[],{now:day}).trailCount,0);
});

test('Taste Map uses native expandable trails with escaped labels and honest empty state',()=>{
  const args={catalog:[],current:null,allGenres:['all'],challengeIds:[],challengeResponses:[]};
  const state={...createInitialState(),history:[event('a',Date.now(),'explore',{title:'<unsafe>',artist:'<artist>'})]};
  const markup=createViews({...args,state}).renderTaste();
  assert.match(markup,/id="discovery-trails-heading">Discovery Trails/);
  assert.match(markup,/<details class="discovery-trail" data-trail-path="explore">/);
  assert.match(markup,/&lt;unsafe&gt;/);assert.doesNotMatch(markup,/<unsafe>/);
  assert.match(createViews({...args,state:createInitialState()}).renderTaste(),/No recorded choices yet/);
});
