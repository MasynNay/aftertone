import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createInitialState} from '../app/src/taste.mjs';
import {STORAGE_KEY,loadState,saveState} from '../app/src/persistence.mjs';
import {createTournament,DUEL_STORAGE_KEY,loadDuelStore,saveDuelStore,nextDuelMatch,voteDuel} from '../app/src/duels.mjs';
import {BACKUP_FORMAT,BACKUP_VERSION,BACKUP_MAX_BYTES,createProgressBackup,inspectProgressBackup,compareProgressSummaries,compareProgressContents,snapshotProgressForRestore,restoreProgressBackup,reviewProgressBackup} from '../app/src/progress-backup.mjs';
import {createViews} from '../app/public/views.js';

function storage(initial={}) {
  const values=new Map(Object.entries(initial));
  return {
    getItem:key=>values.has(key)?values.get(key):null,
    setItem:(key,value)=>values.set(key,value),
    removeItem:key=>values.delete(key),
    entries:()=>Object.fromEntries(values),
  };
}
const songs=Array.from({length:4},(_,i)=>({
  id:'deezer:'+(200+i),title:'Fixture '+i,artist:'Test Artist '+i,genre:'unknown',source:'deezer'
}));
function populated() {
  const s=storage();
  const original={...createInitialState(),theme:'night',discoveryMix:'explore',
    favorites:[songs[0].id],
    savedTracks:[songs[0]],
    history:[{id:songs[0].id,action:'like',artist:songs[0].artist,title:songs[0].title,genre:'unknown',context:'discovery',
      route:'explore',recognized:true,correct:true,mood:'Bright',at:1730000000000}]};
  assert.equal(saveState(s,original),true);
  assert.equal(saveDuelStore(s,[createTournament({id:'duel_backup123',name:'Backup Cup',tracks:songs})]),true);
  s.setItem('aftertone:tune-lab:v1',JSON.stringify({answered:4,correct:3}));
  s.setItem('aftertone:favorite-artists:v1',JSON.stringify(['Test Artist','Another Artist']));
  s.setItem('aftertone:optional-playlist:v1',JSON.stringify({tracks:[
    {artist:'Some Artist',title:'An Original Song'},
    {artist:'Different Artist',title:'Another Song'},
  ]}));
  s.setItem('aftertone:lyric-offsets:v1',JSON.stringify({'deezer:200':45,'deezer:201':84}));
  return s;
}
test('backup round trip preserves favorites, history, volume, themes, music duels and quiz',()=>{
  const from=populated();
  const exported=createProgressBackup(from,'2026-11-11T00:00:00.000Z');
  const parsed=JSON.parse(exported);
  assert.equal(parsed.format,BACKUP_FORMAT);
  assert.equal(parsed.version,BACKUP_VERSION);
  assert.equal(parsed.tournaments.length,1);
  assert.equal(parsed.artists.length,2);
  assert.equal(parsed.playlist.tracks.length,2);
  assert.equal(parsed.lyricOffsets['deezer:200'],45);
  const to=storage();
  const info=restoreProgressBackup(to,exported);
  assert.deepEqual(info,{favorites:1,decisions:1,tournaments:1,artists:2,
    quizAnswered:4,quizCorrect:3,playlistTracks:2,lyricOffsets:2,version:2});
  assert.equal(loadState(to).discoveryMix,'explore');
  assert.deepEqual(loadState(to).favorites,[songs[0].id]);
  assert.equal(loadState(to).history[0].mood,'Bright');
  assert.equal(loadState(to).history[0].title,songs[0].title);
  assert.equal(loadDuelStore(to).length,1);
  assert.equal(JSON.parse(to.getItem('aftertone:tune-lab:v1')).correct,3);
  assert.deepEqual(JSON.parse(to.getItem('aftertone:favorite-artists:v1')),['Test Artist','Another Artist']);
  assert.equal(JSON.parse(to.getItem('aftertone:optional-playlist:v1')).tracks[1].title,'Another Song');
  assert.equal(JSON.parse(to.getItem('aftertone:lyric-offsets:v1'))['deezer:201'],84);
});
test('invalid JSON, wrong versions, oversized files and corrupt track IDs do not mutate storage',()=>{
  const s=populated();
  const backup=createProgressBackup(s);
  const before=s.entries();
  for (const invalid of [
    '{',
    JSON.stringify({format:'some-other-app',version:1}),
    JSON.stringify({...JSON.parse(backup),version:777}),
    JSON.stringify({...JSON.parse(backup),session:{version:1,history:[],favorites:[]}}),
    JSON.stringify({...JSON.parse(backup),session:{...JSON.parse(backup).session,favorites:['bad:id']}}),
    JSON.stringify({...JSON.parse(backup),artists:['same','same']}),
    JSON.stringify({...JSON.parse(backup),tournaments:[{id:'duel_bad',entries:[]}]}),
    JSON.stringify({...JSON.parse(backup),playlist:{tracks:[{artist:'A',title:'Valid'},{artist:'A',title:'Valid'}]}}),
    JSON.stringify({...JSON.parse(backup),playlist:{tracks:[{artist:'https://invalid.example',title:'Valid'}]}}),
    JSON.stringify({...JSON.parse(backup),playlist:{tracks:[{artist:'A',title:42}]}}),
    JSON.stringify({...JSON.parse(backup),lyricOffsets:{'bad-id':30}}),
    JSON.stringify({...JSON.parse(backup),lyricOffsets:{'deezer:200':-10}}),
    JSON.stringify({...JSON.parse(backup),lyricOffsets:{'deezer:200':Infinity}}),
    JSON.stringify({...JSON.parse(backup),lyricOffsets:{'deezer:200':'55'}}),
    JSON.stringify({...JSON.parse(backup),lyricOffsets:{'deezer:200':999999}}),
    JSON.stringify({...JSON.parse(backup),playlist:undefined}),
    JSON.stringify({...JSON.parse(backup),lyricOffsets:undefined}),
    'x'.repeat(BACKUP_MAX_BYTES+1),
  ]) {
    assert.throws(()=>restoreProgressBackup(s,invalid));
    assert.deepEqual(s.entries(),before);
  }
});
test('storage write error rolls back all modified keys without partial import',()=>{
  const current=populated();
  const source=populated();
  const newState=loadState(source);
  newState.theme='day';
  newState.history=[];
  newState.favorites=[];
  source.setItem(STORAGE_KEY,JSON.stringify(newState));
  const backup=createProgressBackup(source);
  const saved=current.entries();
  let writes=0;
  const flaky={
    getItem:key=>current.getItem(key),
    setItem:(key,value)=>{if(++writes===3)throw new Error('quota exceeded');current.setItem(key,value);},
    removeItem:key=>current.removeItem(key),
  };
  assert.throws(()=>restoreProgressBackup(flaky,backup),/previous data was restored/);
  assert.deepEqual(current.entries(),saved);
});
test('imported extra fields cannot become persistent history script/data values',()=>{
  const raw=JSON.parse(createProgressBackup(populated()));
  raw.session.history[0].unexpected={html:'<img src=x onerror=alert(1)>'};
  raw.session.history[0].mood='<b>dangerous</b>';
  const dest=storage();
  restoreProgressBackup(dest,JSON.stringify(raw));
  const event=loadState(dest).history[0];
  assert.equal(event.unexpected,undefined);
  assert.equal(event.mood,'<b>dangerous</b>'); // Escaped by the existing html() renderer.
});
test('Collection backup and restore actions appear even with an empty collection',()=>{
  const state=createInitialState();
  const markup=createViews({state,catalog:[],current:null,allGenres:['all'],
    challengeIds:[],challengeResponses:[],catalogWarning:'',catalogLive:true,
    collectionQuery:'',collectionSort:'recent'}).renderCollection();
  assert.match(markup,/data-action="backup-progress"/);
  assert.match(markup,/Restore replaces your current progress; download a backup first/);
   assert.match(markup,/Backup files are not encrypted/);
   assert.match(markup,/Version 2 backups include saved tracks, listening choices, preferences, Music Duels, imported playlist song names and manual lyric timing offsets/);
   assert.match(markup,/id="progress-backup-status"[^>]*role="status" aria-live="polite" aria-atomic="true" hidden/);
   assert.match(markup,/data-action="restore-progress" aria-describedby="collection-backup-note"/);
  assert.doesNotMatch(markup,/imported playlist files and lyric timing offsets are not included/);
  assert.match(markup,/data-action="restore-progress"/);
  assert.match(markup,/id="progress-backup-file"/);
});
test('inspection previews counts without modifying storage',()=>{
  const current=populated();
  const original=current.entries();
  const preview=inspectProgressBackup(createProgressBackup(current));
  assert.equal(preview.summary.tournaments,1);
  assert.equal(preview.summary.artists,2);
  assert.equal(preview.summary.quizAnswered,4);
  assert.equal(preview.summary.quizCorrect,3);
  assert.equal(preview.writes.length,6);
  assert.deepEqual(current.entries(),original);
  assert.match(current.getItem(DUEL_STORAGE_KEY),/Backup Cup/);
});

test('v1 legacy backups remain restorable without deleting newer optional local data',()=>{
  const original=populated();
  const legacy=JSON.parse(createProgressBackup(original));
  legacy.version=1;
  delete legacy.playlist;
  delete legacy.lyricOffsets;
  const destination=populated();
  destination.setItem('aftertone:optional-playlist:v1',JSON.stringify({tracks:[{artist:'Retained Artist',title:'Retained Song'}]}));
  destination.setItem('aftertone:lyric-offsets:v1',JSON.stringify({'deezer:222':33}));
  const optionalBefore=[
    destination.getItem('aftertone:optional-playlist:v1'),
    destination.getItem('aftertone:lyric-offsets:v1'),
  ];
  const result=restoreProgressBackup(destination,JSON.stringify(legacy));
  assert.equal(result.version,1);
  assert.equal(result.playlistTracks,null);
  assert.equal(result.lyricOffsets,null);
  assert.equal(destination.getItem('aftertone:optional-playlist:v1'),optionalBefore[0]);
  assert.equal(destination.getItem('aftertone:lyric-offsets:v1'),optionalBefore[1]);
  assert.equal(loadState(destination).favorites.length,1);
});
test('v2 null playlist clears an old playlist; empty offsets replace old timings',()=>{
  const source=populated();
  source.removeItem('aftertone:optional-playlist:v1');
  source.removeItem('aftertone:lyric-offsets:v1');
  const exportFile=createProgressBackup(source);
  const parsed=JSON.parse(exportFile);
  assert.equal(parsed.playlist,null);
  assert.deepEqual(parsed.lyricOffsets,{});
  const target=populated();
  const result=restoreProgressBackup(target,exportFile);
  assert.equal(result.playlistTracks,0);
  assert.equal(result.lyricOffsets,0);
  assert.equal(target.getItem('aftertone:optional-playlist:v1'),null);
  assert.deepEqual(JSON.parse(target.getItem('aftertone:lyric-offsets:v1')),{});
});
test('invalid local optional data fails export instead of silently losing playlist or lyric offsets',()=>{
  const source=populated();
  source.setItem('aftertone:optional-playlist:v1','{broken');
  assert.throws(()=>createProgressBackup(source),/damaged/);
  source.setItem('aftertone:optional-playlist:v1',JSON.stringify({tracks:[{artist:'Valid Artist',title:'Valid Track'}]}));
  source.setItem('aftertone:lyric-offsets:v1',JSON.stringify({'deezer:200':'bad offset'}));
  assert.throws(()=>createProgressBackup(source),/invalid lyric timing/);
});
test('writes to optional keys are rolled back after a late storage failure',()=>{
  const source=populated();
  const candidate=JSON.parse(createProgressBackup(source));
  candidate.playlist={tracks:[{artist:'Fresh Artist',title:'Fresh Song'}]};
  candidate.lyricOffsets={'deezer:888':26};
  const dest=populated();
  const previous=dest.entries();
  let count=0;
  const storage={
    getItem:key=>dest.getItem(key),
    setItem:(key,v)=>{if(++count===6)throw new Error('quota');dest.setItem(key,v);},
    removeItem:key=>dest.removeItem(key),
  };
  assert.throws(()=>restoreProgressBackup(storage,JSON.stringify(candidate)),/previous data was restored/);
  assert.deepEqual(dest.entries(),previous);
});

test('export refuses corrupt local progress instead of silently backing up an empty profile',()=>{
  const corruptions=[
    [STORAGE_KEY,'{',/Listening progress data .* damaged/],
    [STORAGE_KEY,'null',/Listening progress data .* damaged/],
    [STORAGE_KEY,JSON.stringify({...createInitialState(),favorites:['invalid:id']}),/Listening progress data .* damaged/],
    [DUEL_STORAGE_KEY,'{',/Music Duels data .* damaged/],
    [DUEL_STORAGE_KEY,JSON.stringify({version:1,tournaments:[{bad:true}]}),/Music Duels data .* damaged/],
    ['aftertone:tune-lab:v1','{',/Tune Lab data .* damaged/],
    ['aftertone:tune-lab:v1',JSON.stringify({answered:'not-a-number',correct:1}),/Tune Lab data .* damaged/],
    ['aftertone:favorite-artists:v1','{',/Favorite artists data .* damaged/],
    ['aftertone:favorite-artists:v1',JSON.stringify(['Same Artist','Same Artist']),/Favorite artists data .* damaged/],
  ];
  for(const [key,value,error] of corruptions){
    const source=populated();
    source.setItem(key,value);
    const before=source.entries();
    assert.throws(()=>createProgressBackup(source),error,
      'Backup must not substitute empty defaults for damaged '+key);
    assert.deepEqual(source.entries(),before,
      'Failed backup must not change or delete corrupt user data in '+key);
  }
});

test('fresh sessions and legacy v1 sessions without savedTracks remain exportable',()=>{
  const empty=JSON.parse(createProgressBackup(storage()));
  assert.equal(empty.version,BACKUP_VERSION);
  assert.deepEqual(empty.session.favorites,[]);
  assert.deepEqual(empty.tournaments,[]);
  assert.deepEqual(empty.quiz,{answered:0,correct:0});
  assert.deepEqual(empty.artists,[]);

  const legacy=populated();
  const raw=JSON.parse(legacy.getItem(STORAGE_KEY));
  delete raw.savedTracks; // Older legitimate local sessions lacked this field.
  legacy.setItem(STORAGE_KEY,JSON.stringify(raw));
  const previous=legacy.entries();
  const exported=JSON.parse(createProgressBackup(legacy));
  assert.equal(exported.session.history.length,1);
  assert.deepEqual(exported.session.favorites,[songs[0].id]);
  assert.deepEqual(exported.session.savedTracks,[]);
  assert.equal(exported.tournaments.length,1);
  assert.deepEqual(legacy.entries(),previous,
    'Export must not rewrite or migrate live saved records in place');
});


test('authentic older v1 backup without savedTracks restores favorite IDs without invented track details',()=>{
  const source=populated();
  const original=JSON.parse(createProgressBackup(source));
  const legacy={
    ...original,version:1,
    session:{...original.session},
  };
  delete legacy.session.savedTracks; // Genuine early app records lacked this key.
  delete legacy.playlist;
  delete legacy.lyricOffsets;
  const payload=JSON.stringify(legacy);
  const inspected=inspectProgressBackup(payload);
  assert.equal(inspected.summary.version,1);
  assert.equal(inspected.summary.missingFavoriteMetadata,1);
  assert.equal(inspected.summary.favorites,1);
  assert.equal(inspected.summary.decisions,1);
  assert.equal(inspected.writes.length,4);
  const target=populated();
  target.setItem('aftertone:optional-playlist:v1',
    JSON.stringify({tracks:[{artist:'Unrelated Existing',title:'Do Not Lose Me'}]}));
  target.setItem('aftertone:lyric-offsets:v1',JSON.stringify({'deezer:888':33}));
  const optionalBefore=[
    target.getItem('aftertone:optional-playlist:v1'),
    target.getItem('aftertone:lyric-offsets:v1'),
  ];
  const summary=restoreProgressBackup(target,payload);
  assert.equal(summary.missingFavoriteMetadata,1);
  assert.deepEqual(loadState(target).favorites,original.session.favorites);
  assert.deepEqual(loadState(target).history,original.session.history);
  assert.deepEqual(loadState(target).savedTracks,[],
    'Never invent song names or artwork for legacy favorite IDs');
  assert.deepEqual([
    target.getItem('aftertone:optional-playlist:v1'),
    target.getItem('aftertone:lyric-offsets:v1'),
  ],optionalBefore,'Old backups must preserve optional data absent from their schema');
});

test('v2 must still reject missing savedTracks and v1 must reject explicit bad savedTracks',()=>{
  const source=populated();
  const candidate=JSON.parse(createProgressBackup(source));
  const target=populated();
  const prior=target.entries();
  const invalid=[
    {...candidate,session:{...candidate.session,savedTracks:undefined}},
    {...candidate,session:{...candidate.session,savedTracks:null}},
    {...candidate,session:{...candidate.session,savedTracks:'not a collection'}},
    {...candidate,version:1,session:{...candidate.session,savedTracks:null}},
    {...candidate,version:1,session:{...candidate.session,savedTracks:{}}},
  ];
  for(const data of invalid){
    assert.throws(()=>restoreProgressBackup(target,JSON.stringify(data)),
      /unsupported or malformed listening session/);
    assert.deepEqual(target.entries(),prior,
      'Invalid current/legacy backups must not change local progress');
  }
});

test('v2 export from a genuine older local session warns when favorites lack metadata',()=>{
  const local=populated();
  const old=JSON.parse(local.getItem(STORAGE_KEY));
  delete old.savedTracks; // Legitimate old state is exportable to v2.
  local.setItem(STORAGE_KEY,JSON.stringify(old));
  const before=local.entries();
  const exported=createProgressBackup(local);
  const input=JSON.parse(exported);
  assert.equal(input.version,2);
  assert.deepEqual(input.session.favorites,[songs[0].id]);
  assert.deepEqual(input.session.savedTracks,[]);
  const preview=inspectProgressBackup(exported).summary;
  assert.equal(preview.missingFavoriteMetadata,1);
  assert.equal(preview.favorites,1);
  assert.deepEqual(local.entries(),before,
    'Checking metadata must never mutate the original browser');
});

test('normal backed-up favorites with metadata never trigger a missing-song warning',()=>{
  const backup=createProgressBackup(populated());
  const info=inspectProgressBackup(backup).summary;
  assert.equal(info.missingFavoriteMetadata,undefined);
  const code=readFileSync(new URL('../app/public/main.js',import.meta.url),'utf8');
  assert.match(code,/const missing=preview\.missingFavoriteMetadata \|\| 0/);
  assert.match(code,/no song title or artist metadata in this file/);
  assert.match(code,/favorite IDs and listening decisions can be restored/);
  assert.match(code,/const \{summary\}=inspectProgressBackup\(payload\)/);
});

test('restore preview reports changes and losses, without changing local storage',()=>{
  const browser=populated();
  const source=populated();
  const edited=loadState(source);
  edited.favorites=[];
  edited.history=[];
  source.setItem(STORAGE_KEY,JSON.stringify(edited));
  source.setItem('aftertone:tune-lab:v1',JSON.stringify({answered:1,correct:1}));
  source.removeItem('aftertone:optional-playlist:v1');
  const current=inspectProgressBackup(createProgressBackup(browser)).summary;
  const incoming=inspectProgressBackup(createProgressBackup(source)).summary;
  const snapshot=browser.entries();
  const result=compareProgressSummaries(current,incoming);
  assert.ok(result.lines.includes('Saved songs: 1 → 0 (-1)'));
  assert.ok(result.lines.includes('Listening choices: 1 → 0 (-1)'));
  assert.ok(result.lines.includes('Tune Lab answers: 4 → 1 (-3)'));
  assert.ok(result.lines.includes('Imported playlist songs: 2 → 0 (-2)'));
  assert.ok(result.reductions.includes('Saved songs'));
  assert.ok(result.reductions.includes('Imported playlist songs'));
  assert.deepEqual(browser.entries(),snapshot,'Preview must not change the browser');
});
test('legacy v1 comparison explicitly preserves optional data',()=>{
  const current=inspectProgressBackup(createProgressBackup(populated())).summary;
  const old={...current,version:1,playlistTracks:null,lyricOffsets:null};
  const result=compareProgressSummaries(current,old);
  assert.ok(result.lines.some(line=>line.startsWith('Imported playlist songs: unchanged')));
  assert.ok(result.lines.some(line=>line.startsWith('Lyric timing adjustments: unchanged')));
  assert.deepEqual(result.reductions,[]);
  assert.throws(()=>compareProgressSummaries(null,old),/required/);
  assert.throws(()=>compareProgressSummaries(current,{...old,favorites:-1}),/Invalid incoming/);
});
test('restore confirmation surfaces the comparison and warns when counts fall',()=>{
  const code=readFileSync(new URL('../app/public/main.js',import.meta.url),'utf8');
  const restore=code.split('async function importProgressBackupFile(file) {')[1]
    ?.split('// Native artwork can expire')[0] || '';
  assert.match(restore,/compareProgressSummaries\(current,preview\)/);
  assert.match(restore,/WARNING: Restoring would reduce:/);
  assert.match(restore,/Current browser progress could not be verified/);
  assert.match(restore,/if\(!window.confirm\(message\)\)/);
  assert.match(restore,/restoreProgressBackup\(localStorage,content,\{expectedSnapshot\}\)/);
  assert.ok(restore.indexOf('compareProgressSummaries')<restore.indexOf('window.confirm'));
  assert.ok(restore.indexOf('window.confirm')<restore.indexOf('restoreProgressBackup(localStorage,content,{expectedSnapshot})'));
});

test('identity-aware restore warns about same-size replacements and changed decisions without writes',()=>{
  const browser=populated();
  const current=inspectProgressBackup(createProgressBackup(browser));
  const replacement=JSON.parse(createProgressBackup(browser));
  replacement.session.favorites=[songs[1].id];
  replacement.session.savedTracks=[songs[1]];
  replacement.session.history[0].action='pass';
  replacement.artists=['Different Artist','Another Artist'];
  replacement.playlist.tracks[0]={artist:'New Artist',title:'New Song'};
  replacement.lyricOffsets['deezer:200']=46;
  const before=browser.entries();
  const incoming=inspectProgressBackup(JSON.stringify(replacement));
  assert.deepEqual(compareProgressSummaries(current.summary,incoming.summary).reductions,[]);
  const changes=compareProgressContents(current,incoming);
  for(const label of ['Saved songs absent from backup','Listening choices changing Keep/Pass',
    'Favorite artists absent from backup','Imported playlist songs absent from backup','Lyric timing adjustments changing value'])
    assert.ok(changes.some(item=>item.label===label&&item.count===1),label);
  assert.deepEqual(browser.entries(),before);
  assert.deepEqual(compareProgressContents(current,current),[]);
});
test('retained favorites losing metadata are distinguished from missing IDs and old optional data is preserved',()=>{
  const current=inspectProgressBackup(createProgressBackup(populated()));
  const replacement=JSON.parse(createProgressBackup(populated()));
  replacement.version=1;delete replacement.session.savedTracks;delete replacement.playlist;delete replacement.lyricOffsets;
  const changes=compareProgressContents(current,inspectProgressBackup(JSON.stringify(replacement)));
  assert.deepEqual(changes,[{label:'Retained favorites losing song details',count:1}]);
  assert.throws(()=>compareProgressContents({},current),/Validated restore plans/);
});

test('stale confirmation refuses to overwrite a later local change without writing any key',()=>{
  const dest=populated(),payload=createProgressBackup(populated());
  const expectedSnapshot=snapshotProgressForRestore(dest,inspectProgressBackup(payload));
  dest.setItem('aftertone:tune-lab:v1',JSON.stringify({answered:5,correct:4}));
  const before=dest.entries();
  const guarded={...dest,setItem:()=>assert.fail('stale restore wrote storage'),removeItem:()=>assert.fail('stale restore removed storage')};
  assert.throws(()=>restoreProgressBackup(guarded,payload,{expectedSnapshot}),/Saved progress changed while confirming.*Nothing was changed/);
  assert.deepEqual(dest.entries(),before);
});
test('legacy v1 confirmation snapshots only replaced keys, preserving later optional changes',()=>{
  const dest=populated(),raw=JSON.parse(createProgressBackup(dest));
  raw.version=1;delete raw.playlist;delete raw.lyricOffsets;
  const payload=JSON.stringify(raw),expectedSnapshot=snapshotProgressForRestore(dest,inspectProgressBackup(payload));
  dest.setItem('aftertone:lyric-offsets:v1',JSON.stringify({'deezer:200':99}));
  assert.equal(restoreProgressBackup(dest,payload,{expectedSnapshot}).version,1);
  assert.equal(JSON.parse(dest.getItem('aftertone:lyric-offsets:v1'))['deezer:200'],99);
});
test('restore checks the complete profile after all writes and rolls back cross-key clobbering',()=>{
  const dest=populated(),raw=JSON.parse(createProgressBackup(dest));
  raw.session.volume=88;raw.lyricOffsets['deezer:200']=99;
  const before=dest.entries();
  let clobber=true;
  const wrapped={...dest,setItem:(key,value)=>{
    dest.setItem(key,value);
    if(key==='aftertone:lyric-offsets:v1'&&clobber){clobber=false;dest.setItem(STORAGE_KEY,'{}');}
  }};
  assert.throws(()=>restoreProgressBackup(wrapped,JSON.stringify(raw)),/previous data was restored/);
  assert.deepEqual(dest.entries(),before);
});
test('rollback does not rewrite untouched keys and reports success only after full readback',()=>{
  const dest=populated(),raw=JSON.parse(createProgressBackup(dest));
  raw.session.volume=88;raw.quiz.answered=9;
  const before=dest.entries();
  let rejected=0;
  const wrapped={...dest,setItem:(key,value)=>{
    if(key==='aftertone:tune-lab:v1'){rejected++;throw new Error('quota');}
    dest.setItem(key,value);
  }};
  assert.throws(()=>restoreProgressBackup(wrapped,JSON.stringify(raw)),/previous data was restored/);
  assert.equal(rejected,1);
  assert.deepEqual(dest.entries(),before);
});
test('unverifiable or incomplete rollback is never reported as successful',()=>{
  const dest=populated(),raw=JSON.parse(createProgressBackup(dest));
  raw.session.volume=88;raw.quiz.answered=9;
  const before=dest.entries();
  let failed=false;
  const wrapped={...dest,setItem:(key,value)=>{
    if(key==='aftertone:tune-lab:v1'){failed=true;throw new Error('quota');}
    if(failed&&key===STORAGE_KEY)return; // silently discard the corrective write
    dest.setItem(key,value);
  }};
  assert.throws(()=>restoreProgressBackup(wrapped,JSON.stringify(raw)),/rollback was incomplete/);
  assert.notEqual(dest.getItem(STORAGE_KEY),before[STORAGE_KEY]);
});

test('duplicate history, saved track and tournament identities are rejected on export and restore',()=>{
  const source=populated();
  const original=JSON.parse(createProgressBackup(source));
  const cases=[
    ['history',STORAGE_KEY,raw=>{raw.session.history.push({...raw.session.history[0],action:'pass'});},raw=>JSON.stringify(raw.session)],
    ['saved tracks',STORAGE_KEY,raw=>{raw.session.savedTracks.push({...raw.session.savedTracks[0],title:'Conflicting title'});},raw=>JSON.stringify(raw.session)],
    ['tournaments',DUEL_STORAGE_KEY,raw=>{raw.tournaments.push({...raw.tournaments[0],name:'Conflicting name'});},raw=>JSON.stringify({version:1,tournaments:raw.tournaments})],
  ];
  for(const [label,key,mutate,localValue] of cases){
    const raw=structuredClone(original);mutate(raw);
    const target=populated(),before=target.entries();
    assert.throws(()=>restoreProgressBackup(target,JSON.stringify(raw)),/duplicate|damaged/,label);
    assert.deepEqual(target.entries(),before,label+' restore changed storage');
    target.setItem(key,localValue(raw));
    const damaged=target.entries();
    assert.throws(()=>createProgressBackup(target),/damaged/,label);
    assert.deepEqual(target.entries(),damaged,label+' export changed storage');
  }
});
test('same-count restore comparison identifies altered saved details and missing or changed duel votes',()=>{
  const browser=populated(),raw=JSON.parse(createProgressBackup(browser));
  const initial=raw.tournaments[0],match=nextDuelMatch(initial);
  const voted=voteDuel(initial,match.id,match.a,1730000000010);
  raw.tournaments=[voted];
  browser.setItem(DUEL_STORAGE_KEY,JSON.stringify({version:1,tournaments:[voted]}));
  const current=inspectProgressBackup(createProgressBackup(browser)),before=browser.entries();
  const altered=structuredClone(raw);
  altered.session.savedTracks[0].title='Altered title';
  altered.tournaments=[initial];
  const lost=inspectProgressBackup(JSON.stringify(altered));
  assert.deepEqual(compareProgressSummaries(current.summary,lost.summary).reductions,[]);
  assert.deepEqual(compareProgressContents(current,lost),[
    {label:'Retained favorites changing title or artist',count:1},
    {label:'Retained tournaments losing or changing recorded votes',count:1}
  ]);
  altered.session.savedTracks=raw.session.savedTracks;
  altered.tournaments=[voteDuel(initial,match.id,match.b,1730000000011)];
  assert.deepEqual(compareProgressContents(current,inspectProgressBackup(JSON.stringify(altered))),[
    {label:'Retained tournaments losing or changing recorded votes',count:1}
  ]);
  const advancedMatch=nextDuelMatch(voted);
  altered.tournaments=[voteDuel(voted,advancedMatch.id,advancedMatch.a,1730000000012)];
  assert.deepEqual(compareProgressContents(current,inspectProgressBackup(JSON.stringify(altered))),[]);
  assert.deepEqual(browser.entries(),before);
});

test('read-only backup review reports same-size identity changes, reductions and no mutation',()=>{
  const current=populated(),raw=JSON.parse(createProgressBackup(current));
  raw.session.savedTracks[0].title='Different title';
  raw.artists=[];
  const before=current.entries();
  const readonly={getItem:current.getItem,setItem:()=>assert.fail('unexpected write'),removeItem:()=>assert.fail('unexpected removal')};
  const review=reviewProgressBackup(readonly,JSON.stringify(raw));
  assert.equal(review.summary.version,2);
  assert.ok(review.lines.includes('Saved songs: 1 → 1 (0)'));
  assert.ok(review.lines.includes('Retained favorites changing title or artist: 1'));
  assert.ok(review.lines.some(line=>line.includes('restoring would reduce Favorite artists')));
  assert.ok(review.lines.at(-1).includes('nothing was restored or uploaded'));
  assert.deepEqual(current.entries(),before);
});
test('backup review distinguishes invalid files, unreadable current data and legacy coverage',()=>{
  const current=populated(),legacy=JSON.parse(createProgressBackup(current));
  legacy.version=1;delete legacy.playlist;delete legacy.lyricOffsets;delete legacy.session.savedTracks;
  const before=current.entries();
  const review=reviewProgressBackup(current,JSON.stringify(legacy));
  assert.ok(review.lines.some(line=>line.includes('Older format')));
  assert.ok(review.lines.some(line=>line.includes('saved IDs lack song details')));
  assert.ok(review.lines.some(line=>line.includes('Imported playlist songs: unchanged')));
  assert.deepEqual(current.entries(),before);
  const unreadable={getItem:()=>{throw new Error('denied')}};
  assert.ok(reviewProgressBackup(unreadable,JSON.stringify(legacy)).lines.some(line=>line.includes('Comparison unavailable')));
  assert.throws(()=>reviewProgressBackup(current,'{'),/not valid JSON/);
  assert.deepEqual(current.entries(),before);
});
test('collection offers a distinct read-only file picker and accessible status',()=>{
  const markup=createViews({state:createInitialState(),catalog:[],current:null,allGenres:['all'],
    challengeIds:[],challengeResponses:[],catalogWarning:'',catalogLive:true,
    collectionQuery:'',collectionSort:'recent'}).renderCollection();
  assert.match(markup,/data-action="check-progress" aria-describedby="collection-backup-note"/);
  assert.match(markup,/id="progress-check-file"[^>]*type="file"[^>]*hidden/);
  assert.match(markup,/Check Backup reviews a local file without restoring it/);
  const code=readFileSync(new URL('../app/public/main.js',import.meta.url),'utf8');
  const review=code.split('async function checkProgressBackupFile(file) {')[1].split('async function importProgressBackupFile(file) {')[0];
  assert.match(review,/reviewProgressBackup\(localStorage,content\)/);
  assert.doesNotMatch(review,/window\.confirm|restoreProgressBackup\(|\.reload\(|\.setItem\(|\.removeItem\(/);
});

test('backup file reads are invalidated by navigation and same-view redraws preserve feedback and busy controls',()=>{
  const code=readFileSync(new URL('../app/public/main.js',import.meta.url),'utf8');
  const nav=code.slice(code.indexOf('function goTo('),code.indexOf('function render()'));
  assert.match(nav,/if\(view==='collection'\)\{progressBackupEpoch\+\+;progressBackupMessage='';\}/);
  assert.match(code,/main\.innerHTML = pages\.renderCollection\(\);\s*syncProgressBackupControls\(\);/);
  assert.match(code,/status\.hidden=!progressBackupMessage;status\.textContent=progressBackupMessage/);
  assert.match(code,/for\(const action of \['backup-progress','check-progress','restore-progress'\]\)/);
  for(const name of ['checkProgressBackupFile','importProgressBackupFile']){
    const start=code.indexOf('async function '+name+'(file)');
    const end=code.indexOf('\n}',start);
    const body=code.slice(start,end);
    assert.match(body,/const epoch=progressBackupEpoch/);
    assert.match(body,/const content=await file\.text\(\);\s*if\(view!=='collection'\|\|epoch!==progressBackupEpoch\)return;/);
    assert.match(body,/finally \{\s*progressRestoreBusy=false;\s*syncProgressBackupControls\(\);/);
  }
});
