import test from 'node:test';
import assert from 'node:assert/strict';
import {discoveryProfile} from '../app/src/discovery-profile.mjs';
import {buildPreferenceProfile,affinity,createCandidateScorer,scoreCandidate,rankedArtistCohort} from '../app/src/discovery/adaptive-ranking.mjs';
import {createViews} from '../app/public/views.js';
import {createInitialState} from '../app/src/taste.mjs';
const history=[{id:'a',action:'like',artist:'Beyoncé',genre:'Rock',route:'balanced'},
 {id:'b',action:'pass',artist:'Beyonce',genre:'rock',context:'search'},
 {id:'c',action:'pass',artist:'<Other>',genre:'Jazz',route:'explore'},
 {id:'d',action:'like',artist:'Unknown',genre:'all',context:'challenge'},
 {id:'e',action:'skip',artist:'Fake'}];
test('profile exposes the exact engine affinity with normalized evidence and honest coverage',()=>{
 const catalog=[{id:'d',artist:'New artist',genre:'unknown',mood:'Dreamy'}];
 const p=discoveryProfile({history,catalog}),engine=buildPreferenceProfile(history,catalog);
 assert.equal(p.total,4);assert.deepEqual(p.coverage,{artists:4,genres:3,moods:1});
 assert.equal(p.rows.find(r=>r.key==='beyonce').score,affinity(engine.artists.get('beyonce')));
 assert.equal(p.rows.find(r=>r.key==='beyonce').keeps,1);assert.equal(p.rows.find(r=>r.key==='beyonce').passes,1);
 assert.equal(p.searches,1);assert.equal(p.challenges,1);assert.equal(p.paths.find(r=>r.id==='explore').passes,1);
});
test('profile filters and limits preserve counts and input data',()=>{
 const before=JSON.stringify(history),p=discoveryProfile({history,dimension:'genres',direction:'negative'});
 assert.equal(p.matching,1);assert.equal(p.rows[0].key,'jazz');assert.equal(JSON.stringify(history),before);
 const large=Array.from({length:30},(_,i)=>({id:String(i),artist:'Artist '+i,action:'like'}));
 const all=discoveryProfile({history:large});assert.equal(all.matching,30);assert.equal(all.rows.length,12);
 assert.equal(discoveryProfile().total,0);
});
test('prepared candidate scorer is equivalent and artist-level randomization does not reward catalog size',()=>{
 const p=buildPreferenceProfile(history),options={mode:'explore',recentArtists:['Beyonce']},scorer=createCandidateScorer(p,options);
 const a={id:'x',artist:'A',genre:'Jazz'},b={id:'y',artist:'B',genre:'Jazz'};
 assert.equal(scorer(a),scoreCandidate(a,p,options));
 // Equal artist-level jitter with deterministic zero selects the first recording.
 const pool=[...Array.from({length:100},(_,i)=>({...a,id:'a'+i})),b];
 const cohort=rankedArtistCohort(pool,p,options,()=>0);
 assert.deepEqual(cohort.map(r=>r.track.id),['a0','y']);
 assert.equal(cohort[0].score,cohort[1].score);
});
test('profile renders escaped evidence, active filters, path controls and challenge guard',()=>{
 const state={...createInitialState(),history};
 const args={state,catalog:[],current:null,allGenres:['all'],challengeIds:[],challengeResponses:[]};
 const html=createViews({...args,profileDirection:'negative'}).renderTaste();
 assert.match(html,/Behind Your Recommendations/);assert.match(html,/&lt;Other&gt;/);
 assert.doesNotMatch(html,/<Other>/);assert.match(html,/data-action="profile-direction" data-value="negative" aria-pressed="true"/);
 assert.match(html,/data-action="profile-path" data-mode="explore"/);
 assert.match(createViews({...args,challengeIds:['a']}).renderTaste(),/data-action="profile-path" data-mode="explore" disabled/);
});
