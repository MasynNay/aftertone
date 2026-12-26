import test from 'node:test';
import assert from 'node:assert/strict';
import {planDailyMix} from '../app/src/discovery/daily-mix.mjs';

const day='2026-12-17';
const song=(id,artist,genre)=>({id,artist,genre});

test('daily plan separates positive artist, positive genre and unseen metadata evidence',()=>{
  const catalog=[song('rated','A','rock'),song('near','B','rock'),song('new','C','jazz'),song('familiar','A','rock'),song('saved','D','pop')];
  const plan=planDailyMix({day,catalog,history:[{id:'rated',action:'like'}],favoriteIds:['saved']});
  assert.deepEqual(plan.entries,[
    {id:'near',lane:'adjacent',evidence:{keeps:1,passes:0}},
    {id:'new',lane:'fresh',evidence:null},
    {id:'familiar',lane:'familiar',evidence:{keeps:1,passes:0}},
  ]);
  assert.deepEqual(plan.coverage,{retainedChoices:1,eligible:3,excluded:2,unidentified:0,negativeArtist:0});
  assert.equal(plan.shortfall,9);
});

test('latest retained decision wins and disliked artists are excluded without inventing evidence',()=>{
  const catalog=[song('a','Björk','pop'),song('b','Bjork','pop'),song('c','Other','pop'),song('d','Unknown','rock')];
  const result=planDailyMix({day,catalog,history:[{id:'a',action:'like'},{id:'a',action:'pass'},{id:'bad',action:'preview'}]});
  assert.equal(result.coverage.retainedChoices,1);
  assert.equal(result.coverage.negativeArtist,1);
  assert.equal(result.coverage.unidentified,1);
  assert.deepEqual(result.entries,[{id:'c',lane:'other',evidence:null}]);
});

test('empty history is honest and output contains no fabricated catalog records or preview URLs',()=>{
  const input=[{...song('a','A','rock'),preview:'secret-url'},song('b','B',''),song('c','Unknown','rock')];
  const result=planDailyMix({day,catalog:input});
  assert.equal(result.coverage.retainedChoices,0);
  assert.equal(result.entries.length,2);
  assert.equal(result.entries.find(e=>e.id==='a').lane,'fresh');
  assert.equal(result.entries.find(e=>e.id==='b').lane,'other');
  assert.ok(result.entries.every(e=>e.evidence===null));
  assert.ok(!JSON.stringify(result).includes('secret-url'));
  assert.equal(planDailyMix({day}).shortfall,12);
});

test('daily plan is stable for distinct catalog IDs even when catalog order changes',()=>{
  const catalog=Array.from({length:40},(_,i)=>song('id-'+i,'Artist '+i,'genre '+i%4));
  const args={day,catalog};
  const first=planDailyMix(args);
  assert.deepEqual(first,planDailyMix({...args,catalog:[...catalog].reverse()}));
  assert.notDeepEqual(first.entries,planDailyMix({...args,day:'2026-12-18'}).entries);
  assert.equal(first.entries.length,12);
});

test('normalized artist cap, duplicate IDs and output bounds hold with large catalogs',()=>{
  const catalog=Array.from({length:5000},(_,i)=>song('id-'+i,'Artist '+i%30,'genre '+i%5));
  catalog.push(song('id-1','Duplicate','other'));
  const result=planDailyMix({day,catalog,limit:1000});
  assert.equal(result.requested,24);
  assert.equal(result.entries.length,24);
  assert.equal(new Set(result.entries.map(e=>e.id)).size,24);
  assert.equal(new Set(result.entries.map(e=>catalog.find(t=>t.id===e.id).artist)).size,24);
  assert.equal(result.coverage.eligible,5000);
  assert.equal(planDailyMix({day,catalog:[song('a','A','rock'),song('b','a','jazz')]}).entries.length,1);
});

test('invalid dates and array inputs fail closed; date and size boundaries are explicit',()=>{
  for(const invalid of [undefined,'2026-02-29','2026-2-01','2026-12-17T00:00:00Z','2026-13-01'])assert.throws(()=>planDailyMix({day:invalid}),RangeError);
  assert.doesNotThrow(()=>planDailyMix({day:'2028-02-29'}));
  assert.throws(()=>planDailyMix({day,catalog:null}),TypeError);
  assert.equal(planDailyMix({day,limit:0}).requested,1);
  assert.equal(planDailyMix({day,limit:NaN}).requested,12);
});

test('mix generation is read-only and historical metadata wins over conflicting catalog metadata',()=>{
  const catalog=Object.freeze([Object.freeze(song('old','Conflicting','pop')),Object.freeze(song('a','Original','rock')),Object.freeze(song('b','Conflicting','pop'))]);
  const history=Object.freeze([Object.freeze({id:'old',artist:'Original',genre:'rock',action:'like'})]);
  const result=planDailyMix({day,catalog,history});
  assert.equal(result.entries.find(e=>e.id==='a').lane,'familiar');
  assert.equal(result.entries.find(e=>e.id==='b').lane,'fresh');
  assert.equal(catalog.length,3);
  assert.equal(history.length,1);
});

import {dailyMixPreview,dailyMixStep,sameDailyLineup,dailyMixReason} from '../app/src/discovery/daily-mix.mjs';
import {dailyMixPanel} from '../app/public/daily-mix-view.js';
import {createViews} from '../app/public/views.js';
import {createInitialState} from '../app/src/taste.mjs';

const loaded=[
  song('original','Held','soul'),song('old','First','rock'),
  song('search','Search only','rock'),song('youtube:1','Video','rock'),
  {...song('video','Video','rock'),source:'youtube'},song('a','Next','rock'),
  song('b','First','blues'),song('c','Unknown artist','soul'),song('d','Last','pop')
];
const review=(extra={})=>dailyMixPreview({day,tracks:loaded.filter(t=>t.id!=='search'),
  catalog:loaded,history:[{id:'old',action:'like'}],favorites:[],currentId:'original',...extra});
const lookup=id=>loaded.find(t=>t.id===id);

test('review respects route eligibility, held song, video exclusion and historical labels',()=>{
  const plan=review();
  assert.deepEqual(plan.entries.map(e=>e.id),['a','d','b']);
  assert.equal(plan.shortfall,9);
  assert.equal(dailyMixReason(plan.entries[0]),'Genre · 1 Keep / 0 Passes');
  assert.equal(dailyMixReason(plan.entries[2]),'Artist · 1 Keep / 0 Passes');
  assert.equal(review({tracks:[]}).entries.length,0);
  assert.equal(review({tracks:[lookup('a')]}).entries[0].lane,'adjacent');
  assert.throws(()=>planDailyMix({day,candidateIds:['a']}),TypeError);
});

test('a stale date, lineup, preference or reordered pick requires another review',()=>{
  const plan=review();
  assert.ok(sameDailyLineup(plan,review()));
  assert.ok(!sameDailyLineup(plan,review({day:'2026-12-18'})));
  assert.ok(!sameDailyLineup(plan,review({favorites:['a']})));
  assert.ok(!sameDailyLineup(plan,{...plan,entries:[...plan.entries].reverse()}));
  assert.ok(!sameDailyLineup(plan,review({history:[{id:'old',action:'like'},{id:'x',genre:'rock',action:'like'}]})));
});

test('stepping respects both boundaries, skips missing or blocked songs and revisits neutral picks only',()=>{
  const plan=review(),opts={history:[],favorites:[],failed:new Set(),skipped:new Set(),lookup};
  const step=(index,direction,extra={})=>dailyMixStep({plan,index},direction,{...opts,...extra});
  assert.equal(step(-1,1).track.id,'a');
  assert.equal(step(2,1),null);
  assert.equal(step(2,-1),null);
  assert.equal(step(2,-1,{skipped:new Set(['a'])}).index,0);
  for(const filter of [{failed:new Set(['d'])},{history:[{id:'d'}]},{favorites:['d']},
    {lookup:id=>id==='d'?null:lookup(id)}]){
    assert.equal(step(0,1,filter).track.id,'b');
    assert.equal(step(2,-1,{...filter,skipped:new Set(['a','d'])}).track.id,'a');
  }
  assert.equal(step(0,0),null);
  assert.equal(lookup('d').seedReason,undefined);
});

test('blind review never resolves metadata, exposes identities or paints per-song reasons',()=>{
  const plan=review(),session={plan,index:1,open:true};
  const markup=dailyMixPanel(session,true,()=>assert.fail('blind view read metadata'));
  assert.match(markup,/Mystery track 1/);
  assert.match(markup,/Track 2 of 3/);
  assert.match(markup,/aria-current="step"/);
  assert.doesNotMatch(markup,/First|Genre ·|Artist ·|data-id|mix-start/);
  const visible=dailyMixPanel({...session,index:-1},false,()=>({title:'<img src=x>',artist:'A & B'}));
  assert.match(visible,/&lt;img src=x&gt;/);
  assert.match(visible,/A &amp; B/);
  assert.doesNotMatch(visible,/<img/);
  assert.match(visible,/Play Daily Mix/);
  assert.doesNotMatch(dailyMixPanel({plan:review({tracks:[]}),index:-1,open:true},false,lookup),/mix-start/);
});

test('Discover offers a mix only outside search, empty states and shared challenges',()=>{
  const current={...loaded[0],source:'deezer'};
  const render=overrides=>createViews({state:createInitialState(),catalog:[current],current,allGenres:['all'],...overrides}).renderDiscovery();
  assert.match(render({}),/id="daily-mix"/);
  for(const options of [{current:null},{searchQuery:'hidden'},{challengeIds:[current.id]}])
    assert.doesNotMatch(render(options),/id="daily-mix"/);
  assert.match(render({feed:{dailyActive:true}}),/class="compact-queue"[^>]+hidden/);
});
