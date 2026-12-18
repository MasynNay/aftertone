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
