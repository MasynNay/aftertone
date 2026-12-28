import test from 'node:test';
import assert from 'node:assert/strict';
import {discoveryAtlas} from '../app/src/discovery-atlas.mjs';
import {ATLAS_JOURNEY_LIMIT,atlasJourneyAdd,atlasJourneyEdit,atlasJourneyDraft,atlasJourneyExport,atlasJourneyReset,atlasJourneyUndoReset} from '../app/src/atlas-journey.mjs';
import {createViews} from '../app/public/views.js';
import {createInitialState} from '../app/src/taste.mjs';

const event=(id,artist,genre='Rock',action='like')=>({id,artist,genre,action,title:'Track '+id,at:Date.now()});

test('journey accepts only displayed bridge artists, caps stops and deduplicates across genres',()=>{
  const history=Array.from({length:6},(_,i)=>event('r'+i,'Artist '+i));
  history.push(event('j0','Artist 0','Jazz'),event('j1','Artist 1','Jazz'));
  const model=discoveryAtlas(history),before=JSON.stringify(model);
  let plan=[];
  assert.equal(atlasJourneyAdd(plan,model,'rock','unknown'),plan);
  plan=atlasJourneyAdd(plan,model,'rock','artist 0');
  assert.equal(atlasJourneyAdd(plan,model,'jazz','artist 0'),plan);
  for(let i=1;i<ATLAS_JOURNEY_LIMIT;i++)plan=atlasJourneyAdd(plan,model,'rock','artist '+i);
  assert.equal(plan.length,ATLAS_JOURNEY_LIMIT);
  assert.equal(atlasJourneyAdd(plan,model,'rock','artist 5'),plan);
  assert.equal(plan[0].genre,'Rock');
  assert.equal(atlasJourneyDraft(plan,'artist 0'),'Artist 0');
  assert.equal(atlasJourneyDraft(plan,'not-planned'),'');
  assert.equal(JSON.stringify(model),before);
});

test('journey editing is immutable, reversible, bounded, and keeps chosen stops independent of current lenses',()=>{
  const history=[event('a','Alpha'),event('b','Beta','Rock','pass')],model=discoveryAtlas(history);
  const empty=[],one=atlasJourneyAdd(empty,model,'rock','alpha');
  const two=atlasJourneyAdd(one,model,'rock','beta');
  const moved=atlasJourneyEdit(two,'beta','up');
  assert.deepEqual(moved.map(s=>s.artist),['Beta','Alpha']);
  assert.deepEqual(two.map(s=>s.artist),['Alpha','Beta']);
  assert.equal(atlasJourneyEdit(moved,'beta','up'),moved);
  assert.equal(atlasJourneyEdit(moved,'alpha','down'),moved);
  assert.equal(atlasJourneyEdit(moved,'invalid','remove'),moved);
  assert.equal(atlasJourneyEdit(moved,'alpha','invalid'),moved);
  assert.deepEqual(atlasJourneyEdit(moved,'beta','down'),two);
  assert.deepEqual(atlasJourneyEdit(moved,'beta','remove'),one);
  assert.equal(discoveryAtlas(history,[],{direction:'like'}).bridges.groups.length,0);
  assert.equal(atlasJourneyDraft(moved,'beta'),'Beta');
  assert.equal(atlasJourneyDraft([{key:'alpha',artist:'Injected'}],'alpha'),'');
  assert.equal(atlasJourneyDraft([{key:'alpha',artist:'Alpha\n'}],'alpha'),'');
  assert.deepEqual(empty,[]);
});

test('journey view escapes names, exposes ordered controls, and disables actions during shared challenges',()=>{
  const history=[event('a','<Alpha>'),event('b','Beta','Rock','pass')];
  const model=discoveryAtlas(history);
  const plan=atlasJourneyAdd(atlasJourneyAdd([],model,'rock','alpha'),model,'rock','beta');
  assert.equal(plan.length,2);
  const state={...createInitialState(),history};
  const args={state,catalog:[],current:null,allGenres:['all'],atlasBridgeKey:'rock',atlasJourney:plan};
  const before=JSON.stringify({state,plan});
  const markup=createViews(args).renderTaste();
  assert.match(markup,/2 of 5 stops planned/);
  assert.match(markup,/class="atlas-journey-stops"/);
  assert.match(markup,/data-action="atlas-journey-add"[^>]+aria-disabled="true"/);
  assert.match(markup,/data-action="atlas-journey-up"[^>]+disabled/);
  assert.match(markup,/data-action="atlas-journey-search"/);
  assert.match(markup,/&lt;Alpha&gt;/);assert.doesNotMatch(markup,/<Alpha>/);
  const filtered=createViews({...args,atlasDirection:'like'}).renderTaste();
  assert.match(filtered,/2 of 5 stops planned/);
  assert.doesNotMatch(filtered,/data-action="atlas-journey-add"/);
  const challenge=createViews({...args,challengeIds:['deezer:1']}).renderTaste();
  assert.doesNotMatch(challenge,/data-action="atlas-journey-add"/);
  assert.match(challenge,/data-action="atlas-journey-search"[^>]+disabled/);
  assert.match(challenge,/data-action="atlas-journey-remove"[^>]+disabled/);
  assert.equal(JSON.stringify({state,plan}),before);
});

test('completion is explicit, reversible and follows the artist through reorder and removal',()=>{
  const model=discoveryAtlas([event('a','Alpha'),event('b','Beta')]);
  const plan=atlasJourneyAdd(atlasJourneyAdd([],model,'rock','alpha'),model,'rock','beta');
  const marked=atlasJourneyEdit(plan,'beta','toggle-completed');
  assert.equal(plan[1].completed,undefined);
  assert.equal(marked[1].completed,true);
  assert.equal(atlasJourneyDraft(marked,'alpha'),'Alpha');
  assert.equal(marked[0].completed,undefined);
  const moved=atlasJourneyEdit(marked,'beta','up');
  assert.equal(moved[0].completed,true);
  assert.equal(atlasJourneyEdit(moved,'beta','toggle-completed')[0].completed,false);
  assert.equal(atlasJourneyEdit(moved,'missing','toggle-completed'),moved);
  assert.equal(atlasJourneyEdit(moved,'beta','remove')[0].completed,undefined);
});

test('portable journey exports only ordered labels and explicit completion, with strict validation',()=>{
  const plan=[{key:'beta',artist:'Beta',genre:'Rock',completed:true,trackId:'deezer:123',at:1},
    {key:'alpha',artist:'Alpha',genre:'Jazz',completed:false,history:['private']}];
  const before=JSON.stringify(plan),payload=atlasJourneyExport(plan);
  assert.deepEqual(payload,{format:'aftertone-journey',version:1,stops:[
    {artist:'Beta',genre:'Rock',completed:true},{artist:'Alpha',genre:'Jazz',completed:false}]});
  assert.equal(JSON.stringify(plan),before);
  assert.equal(atlasJourneyExport([]),null);
  assert.equal(atlasJourneyExport([...plan,plan[0]]),null);
  assert.equal(atlasJourneyExport([{key:'beta',artist:'Wrong',genre:'Rock'}]),null);
  assert.equal(atlasJourneyExport([{key:'beta',artist:'Beta',genre:'Rock'+String.fromCharCode(10)}]),null);
  assert.equal(atlasJourneyExport(Array(6).fill(plan[0])),null);
});

test('journey completion and portable preview are escaped, challenge-safe and match the projection',()=>{
  const state={...createInitialState(),history:[]};
  const plan=[{key:'alpha',artist:'<Alpha>',genre:'Rock',completed:true}];
  const args={state,catalog:[],current:null,allGenres:['all'],atlasJourney:plan};
  const markup=createViews(args).renderTaste();
  assert.match(markup,/1 of 5 stops planned\. 1 completed/);
  assert.match(markup,/data-action="atlas-journey-toggle-completed"[^>]+aria-pressed="true"/);
  assert.match(markup,/Preview portable journey/);
  assert.match(markup,/&lt;Alpha&gt;/);
  assert.doesNotMatch(markup,/<Alpha>/);
  assert.match(markup,/data-action="atlas-journey-export"/);
  const challenge=createViews({...args,challengeIds:['deezer:1']}).renderTaste();
  assert.match(challenge,/data-action="atlas-journey-toggle-completed"[^>]+disabled/);
  assert.match(challenge,/data-action="atlas-journey-export"[^>]+disabled/);
});

test('clear and undo restore the exact route and completion without aliasing or replacing a new route',()=>{
 const plan=[{key:'beta',artist:'Beta',genre:'Rock',completed:true},{key:'alpha',artist:'Alpha',genre:'Jazz'}];
 const reset=atlasJourneyReset(plan);
 assert.deepEqual(reset.plan,[]);assert.deepEqual(reset.undo,plan);
 assert.notEqual(reset.undo,plan);assert.notEqual(reset.undo[0],plan[0]);
 const restored=atlasJourneyUndoReset(reset.plan,reset.undo);
 assert.deepEqual(restored.plan,plan);assert.equal(restored.undo,null);
 assert.notEqual(restored.plan[0],reset.undo[0]);
 assert.deepEqual(atlasJourneyUndoReset(plan,reset.undo),{plan,undo:reset.undo});
 assert.deepEqual(atlasJourneyReset([]),{plan:[],undo:null});
 assert.deepEqual(atlasJourneyUndoReset([],null),{plan:[],undo:null});
 const unexportable=[{key:'alpha',artist:'Alpha',genre:'Rock'+String.fromCharCode(10)}];
 assert.equal(atlasJourneyExport(unexportable),null);
 const cleared=atlasJourneyReset(unexportable);
 assert.deepEqual(atlasJourneyUndoReset(cleared.plan,cleared.undo).plan,unexportable);
});
test('journey clear and undo controls reflect route state and challenge restrictions',()=>{
 const state={...createInitialState(),history:[]},plan=[{key:'alpha',artist:'Alpha',genre:'Rock',completed:true}];
 const args={state,catalog:[],current:null,allGenres:['all']};
 const active=createViews({...args,atlasJourney:plan}).renderTaste();
 assert.match(active,/data-action="atlas-journey-reset"/);assert.doesNotMatch(active,/data-action="atlas-journey-undo-reset"/);
 const cleared=createViews({...args,atlasJourneyUndo:plan}).renderTaste();
 assert.match(cleared,/data-action="atlas-journey-undo-reset"/);assert.doesNotMatch(cleared,/data-action="atlas-journey-reset"/);
 assert.match(createViews({...args,atlasJourneyUndo:plan,challengeIds:['deezer:1']}).renderTaste(),/data-action="atlas-journey-undo-reset"[^>]*disabled/);
});
