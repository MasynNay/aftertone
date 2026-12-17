import test from 'node:test';
import assert from 'node:assert/strict';
import {createViews,TASTE_SECTIONS} from '../app/public/views.js';
import {createInitialState} from '../app/src/taste.mjs';
import {soundDNA} from '../app/src/sound-dna.mjs';
import {discoveryTrails} from '../app/src/discovery-trails.mjs';
import {tasteEvolution} from '../app/src/listening-recap.mjs';

test('combined Taste Map preserves all three features and existing journal with unchanged state',()=>{
  const now=Date.now();
  const history=[
    {id:'deezer:1',action:'like',artist:'Artist A',genre:'Rock',title:'Song A',route:'balanced',at:now-8*86400000},
    {id:'deezer:2',action:'pass',artist:'Artist A',genre:'Rock',title:'Song B',route:'explore',at:now},
    {id:'deezer:3',action:'like',artist:'<Artist B>',genre:'Jazz',title:'Song C',context:'search',route:'familiar',at:now}
  ];
  const state={...createInitialState(),history,favorites:['deezer:1','deezer:3']};
  const before=JSON.stringify(state);
  const markup=createViews({state,catalog:[],current:null,allGenres:['all'],challengeIds:[],challengeResponses:[],recapPeriod:'7'}).renderTaste();
  for(const heading of ['sound-dna-heading','taste-evolution-heading','discovery-trails-heading','journal-heading','discovery-profile-heading']){
    assert.equal(markup.split('id="'+heading+'"').length-1,1,heading);
  }
  assert.match(markup,/&lt;Artist B&gt;/);
  assert.doesNotMatch(markup,/<Artist B>/);
  const dna=soundDNA(history),trails=discoveryTrails(history,[],{now}),evolution=tasteEvolution(history,[],{now,period:'7'});
  assert.equal(dna.total,3);
  assert.equal(trails.decisions,dna.total);
  assert.equal(evolution.current.total+evolution.previous.total,dna.total);
  assert.equal(evolution.current.kept+evolution.previous.kept,dna.kept);
  assert.equal(JSON.stringify(state),before);
});
test('combined Taste Map renders all feature empty states without inventing evidence',()=>{
  const markup=createViews({state:createInitialState(),catalog:[],current:null,allGenres:['all'],challengeIds:[],challengeResponses:[],recapPeriod:'7'}).renderTaste();
  assert.match(markup,/No recorded choices yet. Keep or Pass music to build your Sound DNA/);
  assert.match(markup,/Record choices in both periods to compare keep rates/);
  assert.match(markup,/No recorded choices yet. Explore music/);
  assert.doesNotMatch(markup,/NaN|Infinity/);
});

test('Taste Map navigation has unique, focusable targets and every dated trail has a journal drilldown',()=>{
  const state={...createInitialState(),history:[{id:'deezer:1',action:'like',route:'balanced',at:Date.UTC(2026,0,1)}]};
  const markup=createViews({state,catalog:[],current:null,allGenres:['all'],challengeIds:[],challengeResponses:[],journalDate:'2026-01-01',journalPath:'balanced'}).renderTaste();
  assert.match(markup,/aria-labelledby="taste-nav-heading"/);
  assert.equal(TASTE_SECTIONS.length,9);
  for(const [id] of TASTE_SECTIONS){
    assert.equal(markup.split('id="'+id+'"').length-1,1);
    assert.match(markup,new RegExp('data-target="'+id+'" aria-controls="'+id+'"'));
    const heading=markup.match(new RegExp('<h[23][^>]*id="'+id+'"[^>]*>'))?.[0];
    assert.ok(heading?.includes('tabindex="-1"'),id);
  }
  assert.match(markup,/data-action="trail-journal" data-path="balanced" data-date="2026-01-01"/);
  assert.match(markup,/Date filter: 2026-01-01 UTC/);
  assert.match(markup,/data-action="journal-date-clear"/);
  assert.equal((markup.match(/data-target="taste-nav-heading"/g)||[]).length,8);
});
