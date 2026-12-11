import test from 'node:test';
import assert from 'node:assert/strict';
import {discoveryAtlas,ATLAS_PAIR_LIMIT,ATLAS_SAMPLE_LIMIT} from '../app/src/discovery-atlas.mjs';
import {createViews} from '../app/public/views.js';
import {createInitialState,restoreLastChoice} from '../app/src/taste.mjs';
const e=(id,extra={})=>({id,action:'like',artist:'Beyoncé',genre:'Póp',title:'Song '+id,...extra});
test('atlas counts distinct retained decisions, normalizes labels and prioritizes history metadata',()=>{
 const history=[e('a'),e('b',{artist:'Beyonce',genre:'Pop',action:'pass'}),e('a',{action:'pass'}),e('c',{artist:'Unknown artist',genre:'unknown',title:null}),e('d',{genre:'unknown'}),e('skip',{action:'skip'})];
 const catalog=[{id:'a',artist:'Wrong artist',genre:'Rock'},{id:'c',artist:'Artist C',genre:'Jazz',title:'Recovered title'}];
 const before=JSON.stringify({history,catalog}),result=discoveryAtlas(history,catalog);
 assert.equal(result.decisions,4);assert.equal(result.withArtist,4);assert.equal(result.withGenre,3);assert.equal(result.withBoth,3);
 assert.equal(result.totalPairs,2);assert.equal(result.rows[0].keeps,0);assert.equal(result.rows[0].passes,2);
 assert.equal(result.rows[1].samples[0].title,'Recovered title');assert.equal(JSON.stringify({history,catalog}),before);
});
test('atlas bounds displayed pairs and samples without hiding coverage or manufacturing missing evidence',()=>{
 const many=Array.from({length:40},(_,i)=>e('pair'+i,{artist:'Artist '+i,genre:'Rock'}));
 const repeated=Array.from({length:8},(_,i)=>e('repeat'+i,{title:null}));
 const missing=e('unknown',{artist:'Various artists',genre:'all',title:null});
 const result=discoveryAtlas([...many,...repeated,missing]);
 assert.equal(result.totalPairs,41);assert.equal(result.rows.length,ATLAS_PAIR_LIMIT);
 assert.equal(result.rows[0].total,8);assert.equal(result.rows[0].samples.length,ATLAS_SAMPLE_LIMIT);
 assert.ok(result.rows[0].samples.every(s=>s.title===null));
 assert.equal(result.withBoth,48);assert.equal(result.decisions,49);
 assert.deepEqual(discoveryAtlas([],[]).rows,[]);
});
test('atlas view uses escaped observed labels, native disclosures and updates after undo',()=>{
 const state={...createInitialState(),history:[e('a',{artist:'<Artist>',genre:'Rock',title:'<script>'})]};
 const args={state,catalog:[],current:null,allGenres:['all']};
 const before=JSON.stringify(state),markup=createViews(args).renderTaste();
 assert.match(markup,/id="discovery-atlas-heading" tabindex="-1"/);
 assert.match(markup,/1 of 1 retained choices have both artist and genre details/);
 assert.match(markup,/<details class="atlas-connection"><summary>/);
 assert.match(markup,/&lt;Artist&gt;/);assert.match(markup,/&lt;script&gt;/);
 assert.doesNotMatch(markup,/<Artist>|<script>/);
 assert.equal(JSON.stringify(state),before);
 const undone=createViews({...args,state:restoreLastChoice(state)}).renderTaste();
 assert.match(undone,/No artist–genre connections yet/);
 assert.doesNotMatch(undone,/<details class="atlas-connection">/);
});
