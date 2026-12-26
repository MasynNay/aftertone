import test from 'node:test';
import assert from 'node:assert/strict';
import {startMixRecap,markMixPick,mixResults,mixPlaylistName,prepareMixPlaylist} from '../app/src/discovery/mix-recap.mjs';
import {mixRecapPanel} from '../app/public/daily-mix-view.js';
import {restoreLastChoice} from '../app/src/taste.mjs';

const day='2026-12-26';
const plan={day,entries:Array.from({length:7},(_,i)=>({id:'deezer:'+i}))};
function fixture(){
  const run=startMixRecap(plan);
  const history=[{id:'deezer:0',action:'like',at:1},{id:'deezer:1',action:'pass',at:2},
    {id:'deezer:2',action:'like',at:3}];
  history.forEach((event,i)=>markMixPick(run,i,event));
  markMixPick(run,3,'skipped');
  markMixPick(run,4,'unavailable');
  markMixPick(run,5,'unrated');
  const state={history,favorites:['deezer:0','deezer:2'],personalPlaylists:[]};
  const draft={newId:'pl-new',name:'Road Trip',positions:new Set([2,0])};
  return {run,state,draft};
}

test('mix recap counts unique picks, including skipped, unavailable and untouched tracks',()=>{
  const {run,state}=fixture();
  markMixPick(run,3,'unrated');
  markMixPick(run,3,'skipped');
  markMixPick(run,3,state.history[0]); // wrong pick
  markMixPick(run,3,{id:'deezer:3',action:'like'}); // malformed
  markMixPick(run,99,'skipped');
  assert.deepEqual(mixResults(run,state).counts,{kept:2,passed:1,skipped:1,unavailable:1,unrated:1,pending:1});
  markMixPick(run,3,'unrated');
  assert.equal(mixResults(run,state).counts.skipped,0);
  assert.deepEqual(plan.entries[3],{id:'deezer:3'});
});

test('Undo and later ordinary choices cannot claim an old mix Keep',()=>{
  const {run,state,draft}=fixture();
  const undone=restoreLastChoice(state);
  assert.equal(mixResults(run,undone).counts.kept,1);
  for(const event of [{...state.history[2],at:40},{...state.history[2],action:'pass'}]){
    const changed={...state,history:[...undone.history,event]};
    assert.equal(mixResults(run,changed).picks[2].status,'unrated');
    assert.throws(()=>prepareMixPlaylist(changed,run,draft),/changed/);
  }
  const removed={...state,favorites:['deezer:0']};
  assert.equal(mixResults(run,removed).picks[2].selectable,false);
  assert.throws(()=>prepareMixPlaylist(removed,run,draft),/changed/);
});

test('create is one proposed state with selected Keeps in lineup order and no changes to history',()=>{
  const {run,state,draft}=fixture();
  const before=structuredClone(state);
  const {next,id,added}=prepareMixPlaylist(state,run,draft);
  assert.deepEqual(next.personalPlaylists,[{id:'pl-new',name:'Road Trip',trackIds:state.favorites}]);
  assert.equal(added,2);
  assert.equal(id,'pl-new');
  assert.equal(next.history,state.history);
  assert.equal(next.favorites,state.favorites);
  assert.deepEqual(state,before);
  assert.deepEqual(prepareMixPlaylist(state,run,{...draft,positions:new Set([2])}).next.personalPlaylists[0].trackIds,['deezer:2']);
});

test('append preserves existing order, filters duplicates and rejects redundant and missing destinations',()=>{
  const {run,state,draft}=fixture();
  state.personalPlaylists=[{id:'pl-old',name:'Old',trackIds:['deezer:88','deezer:2']}];
  const append={...draft,destination:'pl-old'};
  const {next,added}=prepareMixPlaylist(state,run,append);
  assert.equal(added,1);
  assert.deepEqual(next.personalPlaylists[0].trackIds,['deezer:88','deezer:2','deezer:0']);
  assert.throws(()=>prepareMixPlaylist(next,run,append),/already/);
  assert.throws(()=>prepareMixPlaylist(state,run,{...draft,destination:'pl-missing'}),/not found/);
  assert.equal(state.personalPlaylists[0].trackIds.length,2);
});

test('invalid selections, duplicate names and capacity errors never leave a partial playlist',()=>{
  const {run,state,draft}=fixture();
  for(const indices of [[],[0,1],[2,4],[-1],[0,999],['0']]){
    assert.throws(()=>prepareMixPlaylist(state,run,{...draft,positions:new Set(indices)}),/Select|changed/);
  }
  assert.throws(()=>prepareMixPlaylist(state,run,{...draft,name:'   '}),/Enter/);
  assert.deepEqual(state.personalPlaylists,[]);
  state.personalPlaylists.push({id:'pl-full',name:'Róad trip',trackIds:Array.from({length:499},(_,i)=>'deezer:'+(i+20))});
  assert.throws(()=>prepareMixPlaylist(state,run,draft),/taken/);
  assert.throws(()=>prepareMixPlaylist(state,run,{...draft,destination:'pl-full'}),/500-song/);
  assert.equal(state.personalPlaylists[0].trackIds.length,499);
});

test('date-based draft names avoid collisions and the playlist limit is enforced',()=>{
  const {run,state,draft}=fixture();
  const base=mixPlaylistName(day,state);
  for(let i=1;i<=30;i++){
    const name=mixPlaylistName(day,state);
    assert.equal(name,i===1?base:base+' ('+i+')');
    state.personalPlaylists.push({id:'pl-'+i,name,trackIds:[]});
  }
  assert.throws(()=>prepareMixPlaylist(state,run,draft),/limit reached/);
});

test('collapsed and blind results never resolve song metadata or put track IDs in the DOM',()=>{
  const {run,state,draft}=fixture();
  const results=mixResults(run,state);
  const recap={...draft,run,open:true};
  const fail=()=>assert.fail('metadata lookup');
  const hidden=mixRecapPanel({...recap,open:false},results,false,fail,[]);
  assert.doesNotMatch(hidden,/mix-save|deezer:/);
  const blind=mixRecapPanel(recap,results,true,fail,[]);
  assert.doesNotMatch(blind,/deezer:|data-id/);
  assert.match(blind,/Mystery track 3/);
  assert.equal((blind.match(/type="checkbox"/g)||[]).length,2);
  assert.match(blind,/Unavailable/);
  assert.match(blind,/Not reached/);
});

test('recap escapes song labels, destination labels, draft text and validation messages',()=>{
  const {run,state,draft}=fixture();
  const bad='"><img src=x>';
  const markup=mixRecapPanel({...draft,run,open:true,name:bad,error:bad},mixResults(run,state),false,
    ()=>({title:bad,artist:'&'}),[{id:'pl-old',name:bad}]);
  assert.doesNotMatch(markup,/<img/);
  assert.match(markup,/&quot;&gt;&lt;img/);
  assert.match(markup,/&amp;/);
});
