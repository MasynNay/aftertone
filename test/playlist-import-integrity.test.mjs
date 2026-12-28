import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePlaylist,buildSeedProfile} from '../app/src/playlist-import.mjs';

const rows = Array.from({length:5000},()=>({artist:'Example Artist',title:'Example Song'}));
const csv = n => 'Artist Name,Track Name\n' + 'Example Artist,Example Song\n'.repeat(n);
const pasted = n => 'Example Artist - Example Song\n'.repeat(n);

test('JSON, CSV and pasted imports reject the 5001st input row even if it is a duplicate',()=>{
  for (const input of [JSON.stringify([...rows,rows[0]]),csv(5001),pasted(5001)]) {
    assert.throws(()=>parsePlaylist(input),/5,000 input songs/);
  }
});
test('exactly 5000 input rows remain valid and deduplicate without truncation',()=>{
  for (const input of [JSON.stringify(rows),csv(5000),pasted(5000)]) {
    assert.equal(parsePlaylist(input).count,1);
  }
});
test('blank pasted lines are not input songs and CR-only lines are recognized',()=>{
  assert.equal(parsePlaylist('Example Artist - First\r'+'\r'.repeat(5001)+'Example Artist - Second').count,2);
});
test('malformed JSON metadata never becomes a fabricated artist or song',()=>{
  const valid={artist:'Example Artist',title:'Real title'};
  const data=parsePlaylist(JSON.stringify([
    {artist:42,title:'Number'},{artist:true,title:'Boolean'},
    {artist:{name:{bad:true}},title:'Object name'},
    {artist:'Example Artist',title:{bad:true}},
    {artist:'Example Artist',title:42},
    {artist:'; Example Artist',title:'Empty lead'},
    {artist:'Unknown; Example Artist',title:'Unknown lead'},
    valid
  ]));
  assert.deepEqual(data.tracks,[valid]);
  assert.throws(()=>parsePlaylist(JSON.stringify([{artist:42,title:'Invalid'}])),/No artist\/title pairs/);
});
test('ordinary artist strings and object credits remain supported',()=>{
  const data=parsePlaylist(JSON.stringify({tracks:{items:[
    {track:{name:'First',artists:[null,{name:{bad:true}},{name:'Example Artist'}]}},
    {track:{title:'Second',artist:{name:'Other Artist'}}},
    {track:{title:'Third',artist:'Example Artist; Guest Artist'}}
  ]}}));
  assert.deepEqual(data.tracks,[
    {artist:'Example Artist',title:'First'},
    {artist:'Other Artist',title:'Second'},
    {artist:'Example Artist',title:'Third'}
  ]);
});
test('raw repeated recordings cannot inflate personalization artist weights',()=>{
  const profile=buildSeedProfile({tracks:[
    {artist:'Example Artist',title:'One'},
    {artist:'EXAMPLE ARTIST',title:'one'},
    {artist:'Other Artist',title:'Two'},
    {artist:'Other Artist',title:'Three'}
  ]});
  assert.equal(profile.totalSongs,3);
  assert.equal(profile.artistCount,2);
  assert.deepEqual(profile.artists,[
    {artist:'Other Artist',count:2},{artist:'Example Artist',count:1}
  ]);
  assert.equal(profile.artists.reduce((sum,a)=>sum+a.count,0),profile.totalSongs);
});
