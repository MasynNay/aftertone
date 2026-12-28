import test from 'node:test';
import assert from 'node:assert/strict';
import {soundDNA,DNA_ROW_LIMIT} from '../app/src/sound-dna.mjs';
import {createInitialState,recordChoice,restoreLastChoice} from '../app/src/taste.mjs';
import {createViews} from '../app/public/views.js';
const choice=(id,action,extra={})=>({id,action,...extra});
test('Sound DNA counts distinct deliberate choices, latest duplicate wins, no fabricated activity',()=>{
  const h=[choice('a','pass',{artist:'Old'}),choice('a','like',{artist:'New'}),
    choice('b','pass'),choice('c','skip'),choice('d','like',{recognized:true}),choice('','like')];
  const before=JSON.stringify(h),r=soundDNA(h);
  assert.deepEqual([r.total,r.kept,r.passed,r.keepRate,r.smallSample],[3,2,1,67,true]);
  assert.equal(r.dimensions.artists.distinct,1);
  assert.equal(r.dimensions.artists.leaders[0].label,'New');
  assert.equal(JSON.stringify(h),before);
});
test('Sound DNA normalizes artist/genre names, prefers historical metadata and reports kept coverage',()=>{
  const h=[choice('a','like',{artist:'Beyoncé',genre:'Póp'}),choice('b','like',{artist:'Beyonce',genre:'Pop'}),
    choice('c','like',{artist:'Unknown artist',genre:'fresh'}),choice('d','pass',{artist:'Other',genre:'Jazz'}),
    choice('e','like')];
  const c=[{id:'a',artist:'Wrong'},{id:'c',artist:'Recovered',genre:'Rock'}];
  const snapshot=JSON.stringify(c),r=soundDNA(h,c);
  assert.equal(r.dimensions.artists.identified,4);
  assert.equal(r.dimensions.artists.kept,3);
  assert.equal(r.dimensions.artists.distinctKept,2);
  assert.equal(r.dimensions.artists.repeated,1);
  assert.equal(r.dimensions.artists.concentration,67);
  assert.equal(r.dimensions.genres.leaders[0].share,67);
  assert.equal(r.dimensions.genres.distinct,3);
  assert.equal(JSON.stringify(c),snapshot);
});
test('Sound DNA keeps searches and challenges separate from route counts',()=>{
  const r=soundDNA([choice('a','like',{route:'familiar'}),choice('b','pass',{context:'search',route:'familiar'}),
    choice('c','like',{context:'challenge',route:'explore'}),choice('d','pass',{route:'unknown'})]);
  assert.deepEqual(r.routes.map(x=>[x.id,x.kept,x.passed]),[['familiar',1,0],['search',0,1],['challenge',1,0],['legacy',0,1]]);
});
test('Sound DNA handles no data and all-pass histories without imaginary concentration',()=>{
  const empty=soundDNA();
  assert.equal(empty.keepRate,null);assert.equal(empty.smallSample,false);
  const r=soundDNA([choice('a','pass',{artist:'Artist'})]);
  assert.equal(r.keepRate,0);assert.equal(r.dimensions.artists.concentration,null);
  assert.deepEqual(r.dimensions.artists.leaders,[]);
});
test('Sound DNA bounds leading labels but uses all known keeps for proportions',()=>{
  const h=Array.from({length:50},(_,i)=>choice('a'+i,'like',{artist:'Artist '+i,genre:'Genre '+i}));
  const r=soundDNA(h);
  assert.equal(r.dimensions.artists.distinctKept,50);assert.equal(r.dimensions.artists.leaders.length,DNA_ROW_LIMIT);
  assert.equal(r.dimensions.artists.leaders[0].share,2);assert.equal(r.smallSample,false);
});
test('Sound DNA reflects Undo without separate persistence',()=>{
  const before=createInitialState();
  const after=recordChoice(before,{id:'deezer:1',action:'like',artist:'Artist'});
  assert.equal(soundDNA(after.history).kept,1);
  assert.equal(soundDNA(restoreLastChoice(after).history).total,0);
});
test('Taste Map shows accessible Sound DNA, escaped metadata and transparent evidence limits',()=>{
  const args={catalog:[],current:null,allGenres:['all'],challengeIds:[],challengeResponses:[]};
  const state={...createInitialState(),history:[choice('a','like',{artist:'<unsafe>',genre:'rock'})]};
  const markup=createViews({...args,state}).renderTaste();
  assert.match(markup,/id="sound-dna-heading">Sound DNA/);
  assert.match(markup,/Small sample/);assert.match(markup,/&lt;unsafe&gt;/);assert.doesNotMatch(markup,/<unsafe>/);
  assert.match(markup,/How these numbers are calculated/);
  assert.match(createViews({...args,state:createInitialState()}).renderTaste(),/No recorded choices yet.*Sound DNA/);
});
