import test from 'node:test';
import assert from 'node:assert/strict';
import {createTournament,nextDuelMatch,voteDuel,duelProgress,saveDuelStore,loadDuelStore} from '../app/src/duels.mjs';
import {createRematch,rivalryRecords,headToHead,rivalryCsv} from '../app/src/duel-rivalries.mjs';
import {renderDuels} from '../app/public/duels-view.js';
const tracks=Array.from({length:4},(_,i)=>({id:'deezer:'+(i+1),source:'deezer',title:'Song '+i,artist:'Artist '+i}));
const create=(format='knockout',themeId='open')=>createTournament({id:'duel_rivalry1',name:'Original Cup',tracks,format,themeId,createdAt:1});
const finish=(t,side='a',time=2)=>{let m;while((m=nextDuelMatch(t)))t=voteDuel(t,m.id,m[side],time);return t;};
test('rematches retain draw, kind, format, theme and snapshots, but start new immutable results',()=>{
 for(const format of ['knockout','league']){
  const prior=finish(create(format,'mystery')),before=JSON.stringify(prior);
  const rematch=createRematch(prior,{id:'duel_rivalry2',createdAt:3});
  assert.equal(rematch.status,'active');assert.equal(rematch.podium,null);assert.equal(rematch.themeId,'mystery');
  assert.equal(rematch.format||'knockout',format);assert.deepEqual(rematch.entries,prior.entries);
  assert.equal(duelProgress(rematch).done,0);assert.equal(JSON.stringify(prior),before);
  assert.throws(()=>createRematch(rematch,{id:'duel_rivalry3'}),/Finish/);
  assert.throws(()=>createRematch(prior,{id:prior.id}),/new tournament ID/);
 }
});
test('head-to-head counts completed games once, orders wins by requested side and ignores active events',()=>{
 const first=finish(create('league')),second=finish(createRematch(first,{id:'duel_rivalry2'}),'b',3);
 const active=createRematch(first,{id:'duel_rivalry3'});
 const records=rivalryRecords([first,second,active,first]);
 assert.equal(records.length,6);assert.ok(records.every(r=>r.matches===2&&r.aWins===1&&r.bWins===1));
 const m=nextDuelMatch(active),record=headToHead([first,second,active],m.b,m.a);
 assert.deepEqual([record.firstWins,record.secondWins,record.matches],[1,1,2]);
 assert.equal(headToHead([first,second],m.a,m.b,second.id).matches,1);
 assert.equal(headToHead([active],m.a,m.b),null);
});
test('bronze matchup is included once, unrelated pairs are not invented, deletion recalculates',()=>{
 const first=finish(create());
 const rows=rivalryRecords([first]);
 assert.equal(rows.reduce((sum,r)=>sum+r.matches,0),4);
 assert.equal(headToHead([first],first.thirdPlace.a,first.thirdPlace.b).matches,1);
 assert.deepEqual(rivalryRecords([]),[]);
});
test('rematch roundtrip uses existing storage and CSV contains only repeated records',()=>{
 const first=finish(create('league')),second=finish(createRematch(first,{id:'duel_rivalry2'}),'b',3);
 const data=new Map(),storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};
 assert.ok(saveDuelStore(storage,[first,second]));assert.deepEqual(loadDuelStore(storage),[first,second]);
 assert.equal(rivalryCsv([first]).trim().split('\r\n').length,1);
 assert.equal(rivalryCsv([first,second]).trim().split('\r\n').length,7);
});
test('rivalries and rematch controls render, active mystery match never reveals head-to-head identities',()=>{
 const original=finish(create('league','mystery'));
 const active=createRematch(original,{id:'duel_rivalry2'});
 const args={catalog:tracks,tournaments:[original,active],selectedId:active.id};
 const html=renderDuels(args);
 assert.match(html,/Rivalries/);assert.match(html,/data-duel-action="rematch"/);
 assert.doesNotMatch(html,/Previous meetings:/);
 const completed=finish(active);
 assert.match(renderDuels({...args,tournaments:[original,completed]}),/6<\/strong> repeated matchups/);
 const plain=finish(create('league'));
 const next=createRematch(plain,{id:'duel_rivalry3'});
 assert.match(renderDuels({...args,tournaments:[plain,next],selectedId:next.id}),/Previous meetings: A/);
});
