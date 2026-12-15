import test from 'node:test';
import assert from 'node:assert/strict';
import {discoveryAtlas} from '../app/src/discovery-atlas.mjs';
import {ATLAS_JOURNEY_LIMIT,atlasJourneyAdd,atlasJourneyEdit,atlasJourneyDraft} from '../app/src/atlas-journey.mjs';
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
  const plan=atlasJourneyAdd(atlasJourneyAdd([],model,'rock','<alpha>'),model,'rock','beta');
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
