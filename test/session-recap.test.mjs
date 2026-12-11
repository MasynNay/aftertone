import test from 'node:test';
import assert from 'node:assert/strict';
import {createSessionRecap,noteRecapEvent,reconcileRecapChoices,sessionRecapCounts} from '../app/src/discovery/session-recap.mjs';
import {createViews} from '../app/public/views.js';
import {createInitialState} from '../app/src/taste.mjs';
const event=(id,action='like',at=1)=>({id,action,at});
test('recap starts opt-in and separates automatic clips, explicit next, unavailable skips and votes',()=>{
 const first=createSessionRecap();
 let r=first;
 for(const kind of ['automatic','automatic','next','unavailable'])r=noteRecapEvent(r,kind);
 r=noteRecapEvent(r,'choice',event('a'));
 r=noteRecapEvent(r,'choice',event('b','pass'));
 r=noteRecapEvent(r,'choice',event('a'));
 assert.deepEqual(sessionRecapCounts(r),{automatic:2,next:1,unavailable:1,keeps:1,passes:1});
 assert.deepEqual(sessionRecapCounts(first),{automatic:0,next:0,unavailable:0,keeps:0,passes:0});
 assert.equal(noteRecapEvent(null,'automatic'),null);
 assert.equal(noteRecapEvent(r,'unknown'),r);
});
test('reconcile retains only original committed choices, including after Undo or history replacement',()=>{
 let r=noteRecapEvent(createSessionRecap(),'choice',event('a'));
 r=noteRecapEvent(r,'choice',event('b','pass'));
 r=noteRecapEvent(r,'automatic');
 const h=[event('a'),event('b','pass',2),event('old')];
 const snapshot=JSON.stringify(h),next=reconcileRecapChoices(r,h);
 assert.deepEqual(sessionRecapCounts(next),{automatic:1,next:0,unavailable:0,keeps:1,passes:0});
 assert.equal(sessionRecapCounts(reconcileRecapChoices(next,[])).keeps,0);
 assert.equal(JSON.stringify(h),snapshot);
});
test('recap view is opt-in, aggregate-only and absent from shared challenges',()=>{
 const track={id:'deezer:1',title:'Fixture',artist:'Artist',source:'deezer',genre:'pop'};
 const args={state:createInitialState(),catalog:[track],current:track,allGenres:['all','pop'],challengeIds:[],challengeResponses:[]};
 assert.match(createViews(args).renderDiscovery(),/Start recap/);
 const r=noteRecapEvent(createSessionRecap(),'automatic');
 const markup=createViews({...args,sessionRecap:r}).renderDiscovery();
 assert.match(markup,/id="session-recap-automatic">1</);
 assert.match(markup,/Clear and stop recap/);
 assert.doesNotMatch(createViews({...args,sessionRecap:r,challengeIds:[track.id]}).renderDiscovery(),/id="session-recap"/);
});
