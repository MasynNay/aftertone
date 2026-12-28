import test from 'node:test';
import assert from 'node:assert/strict';
import {atlasRetrospective,discoveryAtlas} from '../app/src/discovery-atlas.mjs';
import {createViews} from '../app/public/views.js';
import {createInitialState} from '../app/src/taste.mjs';

const now=Date.UTC(2026,11,15,12),start=Date.UTC(2026,11,9);
const e=(id,extra={})=>({id,artist:'Secret Artist',genre:'Rock',title:'Private Song',action:'like',at:now,...extra});
test('retrospective matches Atlas counts, UTC windows, latest choices and metadata coverage',()=>{
 const history=[e('a',{at:start}),e('b',{at:start-1}),e('c',{at:now+1}),e('d',{at:null}),
   e('changed',{at:start}),e('changed',{action:'pass'}),e('fallback',{artist:'unknown',genre:'unknown'}),
   e('missing',{artist:'unknown',genre:'unknown',action:'pass'}),e('skip',{action:'skip'})];
 const catalog=[{id:'fallback',artist:'Recovered Artist',genre:'Jazz'}];
 const state={...createInitialState(),history,favorites:['private-id']};
 const before=JSON.stringify({state,catalog});
 const report=atlasRetrospective({state,catalog,period:'7',now}),atlas=discoveryAtlas(history,catalog,{period:'7',now});
 assert.equal(report.scope.from,'2026-12-09');assert.equal(report.scope.to,'2026-12-15');
 assert.equal(report.scope.retainedChoices,7);assert.equal(report.scope.excludedChoices,3);assert.equal(report.scope.undatedOrFutureChoices,2);
 assert.deepEqual(report.choices,{total:4,keeps:2,passes:2,keepRate:50,datedDecisionDays:2});
 assert.deepEqual(report.coverage,{withArtist:3,withGenre:3,withBoth:3,historyLabels:2,catalogLabels:1});
 assert.equal(report.discovery.connections,atlas.totalPairs);assert.equal(report.discovery.artists,atlas.artists);
 assert.equal(report.discovery.keptArtists,2);
 assert.equal(JSON.stringify({state,catalog}),before);
 const serialized=JSON.stringify(report);
 for(const secret of ['Secret Artist','Private Song','private-id','Recovered Artist','Jazz'])assert.ok(!serialized.includes(secret));
 assert.ok(!('highlights' in report)&&!('lifetimeMilestones' in report));
});

test('optional highlights are bounded, based on Keeps and omit raw history and IDs',()=>{
 const history=Array.from({length:12},(_,i)=>e('private:'+i,{artist:'Artist '+i,genre:'Genre '+i}));
 history.push(e('extra',{artist:'Artist 11',genre:'Genre 11'}),e('pass',{artist:'Pass only',genre:'Pass genre',action:'pass'}));
 const report=atlasRetrospective({state:{history},includeLabels:true,includeMilestones:true,quizStats:{answered:10,correct:10},now});
 assert.equal(report.highlights.artists.length,5);assert.equal(report.highlights.genres.length,5);
 assert.equal(report.highlights.artists[0].label,'Artist 11');
 assert.equal(report.highlights.artists[0].keeps,2);
 assert.ok(report.highlights.artists.every(row=>row.keeps>0));
 assert.ok(report.lifetimeMilestones.earned>0);
 assert.equal(report.lifetimeMilestones.groups.length,3);
 assert.ok(!JSON.stringify(report).includes('private:')&&!JSON.stringify(report).includes('Private Song'));
 assert.ok(!('lifetimeMilestones' in atlasRetrospective({state:{history},includeLabels:true,now})));
});

test('empty retrospective uses null rate and independent scope; preview escapes optional labels',()=>{
 const state={...createInitialState(),history:[e('a',{artist:'<Artist>',at:now-20*86400000})]};
 const empty=atlasRetrospective({state,period:'7',now,includeLabels:true});
 assert.equal(empty.choices.keepRate,null);assert.deepEqual(empty.highlights.artists,[]);
 assert.equal(empty.scope.excludedChoices,1);
 const report=atlasRetrospective({state,period:'30',now,includeLabels:true});
 const markup=createViews({state,catalog:[],current:null,allGenres:['all'],atlasPeriod:'7',atlasDirection:'pass',retrospectiveReport:report}).renderTaste();
 assert.match(markup,/data-action="atlas-retrospective-period" data-value="30" aria-pressed="true"/);
 assert.match(markup,/data-action="atlas-retrospective-labels" aria-pressed="true"/);
 assert.match(markup,/&lt;Artist&gt;/);assert.doesNotMatch(markup,/<Artist>/);
 assert.match(markup,/Preview retrospective JSON/);
 assert.match(markup,/data-action="atlas-period" data-value="7" aria-pressed="true"/);
 assert.match(createViews({state,catalog:[],current:null,allGenres:['all'],retrospectiveReport:empty}).renderTaste(),/No recorded choices for this period/);
});
