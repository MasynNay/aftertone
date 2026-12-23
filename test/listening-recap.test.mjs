import test from 'node:test';
import assert from 'node:assert/strict';
import {listeningRecap,tasteEvolution} from '../app/src/listening-recap.mjs';
import {createInitialState} from '../app/src/taste.mjs';
import {createViews} from '../app/public/views.js';
const now=Date.UTC(2026,10,28,12);
const history=[
  {id:'a',action:'like',artist:'Beyoncé',genre:'Pop',at:Date.UTC(2026,10,22)},
  {id:'b',action:'pass',artist:'Beyonce',genre:'pop',at:now},
  {id:'c',action:'like',artist:'Old Artist',genre:'Rock',at:Date.UTC(2026,10,21,23,59)},
  {id:'d',action:'like',at:null},
  {id:'e',action:'pass',at:now+1},
  {id:'f',action:'skip',at:now}
];
test('recap applies UTC calendar windows and preserves undated decisions in all history',()=>{
  const week=listeningRecap(history,[],{period:'7',now});
  assert.equal(week.total,2);assert.equal(week.kept,1);assert.equal(week.keepRate,50);
  assert.equal(week.artists,1);assert.equal(week.activity.length,7);
  assert.equal(week.activity[0].date,'2026-11-22');assert.equal(week.activity[0].kept,1);
  assert.equal(week.activity.at(-1).passed,1);assert.equal(week.activeDays,2);
  assert.equal(week.undated,2);
  const month=listeningRecap(history,[],{period:'30',now});
  assert.equal(month.total,3);assert.equal(month.activity.length,30);
  const all=listeningRecap(history,[],{now});
  assert.equal(all.total,5);assert.equal(all.kept,3);assert.equal(all.keepRate,60);
  assert.equal(all.activity.length,14);assert.equal(all.dated,3);
  assert.equal(all.unknownArtist,2);assert.equal(all.topArtists[0].total,2);
});
test('recap uses genuine recovered metadata and excludes placeholders from identified artists',()=>{
  const h=[{id:'a',action:'like',artist:'Unknown artist'},{id:'b',action:'pass',artist:'Various Artists'}];
  const snapshot=JSON.stringify(h);
  const r=listeningRecap(h,[{id:'a',artist:'Recovered',genre:'Jazz'}],{now});
  assert.equal(r.artists,1);assert.equal(r.unknownArtist,1);
  assert.equal(r.topArtists[0].label,'Recovered');assert.equal(r.topGenres[0].label,'Jazz');
  assert.equal(JSON.stringify(h),snapshot);
});
test('empty recap has no invented rate or activity and artist rankings remain bounded',()=>{
  const empty=listeningRecap([],[],{period:'bad',now});
  assert.equal(empty.period,'all');assert.equal(empty.keepRate,null);assert.equal(empty.activeDays,0);
  const h=Array.from({length:200},(_,i)=>({id:'id'+i,artist:'Artist '+i,action:'like',at:now}));
  const r=listeningRecap(h,[],{period:'7',now});
  assert.equal(r.artists,200);assert.equal(r.topArtists.length,6);
  assert.equal(r.activity.at(-1).kept,200);
});
test('Taste Map renders accessible recap ranges, chart data and escaped artist drilldown',()=>{
  const state={...createInitialState(),history:[{id:'a',action:'like',artist:'<unsafe>',at:Date.now()}]};
  const html=createViews({state,catalog:[],current:null,allGenres:['all'],challengeIds:[],challengeResponses:[],recapPeriod:'7'}).renderTaste();
  assert.match(html,/Listening Recap/);assert.match(html,/data-period="7" aria-pressed="true"/);
  assert.equal((html.match(/class="recap-day"/g)||[]).length,7);
  assert.match(html,/Daily activity data/);assert.match(html,/data-artist="&lt;unsafe&gt;"/);
  assert.doesNotMatch(html,/<unsafe>/);
});

test('taste evolution compares disjoint UTC periods and excludes unknown/future timestamps',()=>{
  const h=[...history,{id:'old',action:'pass',artist:'Earlier',at:Date.UTC(2026,10,15)},
    {id:'older',action:'like',at:Date.UTC(2026,10,14,23,59)}];
  const snapshot=JSON.stringify(h);
  const r=tasteEvolution(h,[],{period:'7',now});
  assert.deepEqual([r.current.from,r.current.to,r.previous.from,r.previous.to],['2026-11-22','2026-11-28','2026-11-15','2026-11-21']);
  assert.deepEqual([r.current.total,r.previous.total,r.current.artists,r.previous.artists],[2,2,1,2]);
  assert.equal(r.keepRateDelta,0);assert.equal(r.undated,2);assert.equal(r.lowSample,true);
  assert.equal(JSON.stringify(h),snapshot);
});
test('taste evolution avoids invented comparisons and uses catalog metadata without mutating it',()=>{
  const h=[{id:'a',action:'like',at:now},{id:'b',action:'pass',at:now,artist:'Unknown artist'}];
  const c=[{id:'a',artist:'Beyoncé'},{id:'b',artist:'Beyonce'}];
  const r=tasteEvolution(h,c,{period:'all',now});
  assert.equal(r.days,30);assert.equal(r.current.artists,1);assert.equal(r.current.keepRate,50);
  assert.equal(r.previous.keepRate,null);assert.equal(r.keepRateDelta,null);assert.equal(r.comparable,false);
  assert.equal(tasteEvolution([],[],{now}).current.keepRate,null);
});
test('Taste Map includes an accessible comparison table with small-sample disclosure',()=>{
  const time=Date.now();
  const state={...createInitialState(),history:[{id:'a',action:'like',at:time},{id:'b',action:'pass',at:time-7*86400000}]};
  const html=createViews({state,catalog:[],current:null,allGenres:['all'],challengeIds:[],challengeResponses:[],recapPeriod:'7'}).renderTaste();
  assert.match(html,/id="taste-evolution-heading">Taste Evolution/);
  assert.match(html,/data-days="7"/);assert.match(html,/Keep rate change: \+100 percentage points/);
  assert.match(html,/Small sample/);assert.match(html,/2 decisions have unidentified artists/);
});


test('artist overlap compares normalized identities only when both periods have evidence',()=>{
  const earlier=now-7*86400000;
  const h=[{id:'a',action:'like',artist:'Beyoncé',at:now},
    {id:'b',action:'pass',artist:'Beyonce',at:earlier},
    {id:'c',action:'like',artist:'New Artist',at:now},
    {id:'d',action:'like',artist:'Earlier Artist',at:earlier},
    {id:'e',action:'pass',artist:'Unknown artist',at:now},
    {id:'f',action:'skip',artist:'Not a choice',at:now}];
  const r=tasteEvolution(h,[],{period:'7',now});
  assert.deepEqual(r.artistOverlap,{shared:1,currentOnly:1,previousOnly:1});
  assert.equal(r.current.unknownArtist,1);
  assert.equal(tasteEvolution(h.slice(0,1),[],{period:'7',now}).artistOverlap,null);
});
test('genre comparisons merge normalized labels, report coverage, and bound output',()=>{
  const earlier=now-7*86400000;
  const h=[{id:'a',action:'like',genre:'Póp',at:now},
    {id:'b',action:'pass',genre:'Pop',at:earlier},
    {id:'c',action:'like',genre:'unknown',at:earlier},
    {id:'d',action:'pass',at:now}];
  const r=tasteEvolution(h,[{id:'c',genre:'Rock'}],{period:'7',now});
  assert.deepEqual(r.genreCoverage,{current:1,previous:2});
  assert.deepEqual(r.genres[0],{label:'Póp',current:1,previous:1,currentKept:1,previousKept:0});
  assert.equal(r.genres[1].current,0);
  const many=Array.from({length:30},(_,i)=>({id:'g'+i,action:'like',genre:'Genre '+i,at:now}));
  const bounded=tasteEvolution(many,[],{now});
  assert.equal(bounded.genreCount,30);assert.equal(bounded.genres.length,6);
  assert.equal(bounded.genreCoverage.current,30);
});
test('Taste Evolution escapes genre names and discloses one-sided artist evidence',()=>{
  const state={...createInitialState(),history:[{id:'a',action:'like',artist:'Artist',genre:'<unsafe-genre>',at:Date.now()}]};
  const html=createViews({state,catalog:[],current:null,allGenres:['all'],challengeIds:[],challengeResponses:[],recapPeriod:'7'}).renderTaste();
  assert.match(html,/Identify artists in both periods/);
  assert.match(html,/Genre details available for 1\/1 current decisions and 0\/0 previous decisions/);
  assert.match(html,/&lt;unsafe-genre&gt;/);assert.doesNotMatch(html,/<unsafe-genre>/);
});
