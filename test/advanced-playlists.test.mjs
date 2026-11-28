import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialState} from '../app/src/taste.mjs';
import {editPersonalPlaylist,playlistBulkPlan,personalPlaylistCsv} from '../app/src/personal-playlists.mjs';
import {createProgressBackup,inspectProgressBackup,compareProgressContents} from '../app/src/progress-backup.mjs';
import {saveState} from '../app/src/persistence.mjs';
import {createViews} from '../app/public/views.js';
const catalog=Array.from({length:83},(_,i)=>({id:'deezer:'+(i+1),title:'Song '+String(i).padStart(2,'0'),artist:i%2?'B':'A',genre:i%2?'rock':'pop',source:'deezer'}));
const initial=()=>({...createInitialState(),favorites:catalog.map(t=>t.id),savedTracks:catalog,personalPlaylists:[{id:'pl-one',name:'Mix',trackIds:['deezer:1','deezer:3']}]});
const edit=(s,type,opts={})=>editPersonalPlaylist(s,{id:'pl-one',type,...opts});
test('bulk plan includes all filtered pages, excludes existing songs and preserves matching sort',()=>{
 const s=initial(),p=playlistBulkPlan(s,s.personalPlaylists[0],catalog,{genre:'pop',sort:'title'});
 assert.equal(p.matching,42);assert.equal(p.ids.length,40);assert.equal(p.ids[0],'deezer:5');
 const next=edit(s,'add-many',{trackIds:p.ids});
 assert.equal(next.personalPlaylists[0].trackIds.length,42);
 assert.deepEqual(next.favorites,s.favorites);assert.deepEqual(s.personalPlaylists[0].trackIds,['deezer:1','deezer:3']);
 assert.throws(()=>edit(s,'add-many',{trackIds:['deezer:999']}),/currently saved/);
});
test('bulk changes reject capacity overflow atomically and duplicates retain missing IDs',()=>{
 const s=initial(),ids=Array.from({length:500},(_,i)=>'deezer:'+(1000+i));
 s.personalPlaylists[0].trackIds=ids;
 assert.throws(()=>edit(s,'add-many',{trackIds:['deezer:1']}),/500-song/);
 const copy=edit(s,'duplicate',{newId:'pl-copy'});
 assert.equal(copy.personalPlaylists[1].name,'Mix (copy)');assert.deepEqual(copy.personalPlaylists[1].trackIds,ids);
 assert.equal(edit(copy,'duplicate',{newId:'pl-copy2'}).personalPlaylists[2].name,'Mix (copy 2)');
});
test('sort and reverse preserve membership, unknown metadata, and backup detects order changes',()=>{
 const s=initial();s.personalPlaylists[0].trackIds=['deezer:3','deezer:999','deezer:1'];
 const sorted=edit(s,'reorder',{order:'title',catalog});
 assert.deepEqual(sorted.personalPlaylists[0].trackIds,['deezer:1','deezer:3','deezer:999']);
 const reversed=edit(sorted,'reorder',{order:'reverse'});
 assert.deepEqual(reversed.personalPlaylists[0].trackIds,['deezer:999','deezer:3','deezer:1']);
 const snapshot=state=>{const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};assert.ok(saveState(storage,state));return inspectProgressBackup(createProgressBackup(storage));};
 assert.ok(compareProgressContents(snapshot(s),snapshot(sorted)).some(x=>x.label==='Personal playlists reordered in backup'));
});
test('CSV includes unavailable identity and protects formula-like metadata',()=>{
 const p={trackIds:['deezer:1','deezer:999']};
 const csv=personalPlaylistCsv(p,['deezer:1'],[{...catalog[0],title:'=1+1'}]);
 assert.match(csv,/"'=1\+1"/);assert.match(csv,/deezer:999/);assert.match(csv,/Not currently saved/);
});
test('playlist editor exposes full-match tools and disables preview playback for video-only list',()=>{
 const state={...createInitialState(),favorites:['youtube:a'],personalPlaylists:[{id:'pl-one',name:'Video',trackIds:['youtube:a']}]};
 const html=createViews({state,catalog:[{id:'youtube:a',source:'youtube',title:'Video',artist:'Artist'}],current:null,allGenres:['all'],challengeIds:[],challengeResponses:[],personalPlaylistId:'pl-one'}).renderCollection();
 assert.match(html,/data-action="personal-playlist-copy"/);assert.match(html,/data-action="personal-playlist-export"/);
 assert.match(html,/data-kind="playlist" disabled>Play Playlist/);
});
