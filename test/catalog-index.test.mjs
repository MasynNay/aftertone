import test from 'node:test';
import assert from 'node:assert/strict';
import {createCatalogIndex,createSavedEligibilityCache} from '../app/src/catalog-index.mjs';
import {eligibleChallengeTracks} from '../app/src/challenge-draft.mjs';
import {createInitialState} from '../app/src/taste.mjs';
import {createViews} from '../app/public/views.js';
import {readFileSync} from 'node:fs';
test('catalog index preserves first identity, tracks real metadata changes and supports large libraries',()=>{
 const index=createCatalogIndex(),tracks=Array.from({length:10000},(_,i)=>({id:'deezer:'+(i+1),title:'Track '+i,source:'deezer'}));
 for(const track of tracks)assert.equal(index.add(track),true);
 assert.equal(index.revision,10000);
 assert.equal(index.add({...tracks[0],title:'Duplicate'}),false);
 assert.equal(index.get(tracks[0].id),tracks[0]);assert.equal(index.get('missing'),null);
 assert.equal(index.update(tracks[0].id,{title:'Corrected'}),true);assert.equal(tracks[0].title,'Corrected');
 assert.equal(index.update(tracks[0].id,{title:'Corrected'}),false);assert.equal(index.revision,10001);
});
test('eligible favorite cache avoids repeated scans and invalidates on favorite changes and recovery',()=>{
 const index=createCatalogIndex(),tracks=[{id:'deezer:1',source:'deezer'},{id:'deezer:2',source:'deezer'},{id:'youtube:a',source:'youtube'}];
 for(const t of tracks)index.add(t);
 let inspected=0;const read=createSavedEligibilityCache(index,t=>{inspected++;return t.source==='deezer';});
 const favorites=['deezer:1','deezer:3','deezer:2','youtube:a'];
 const first=read(favorites);assert.deepEqual(first,eligibleChallengeTracks(favorites,tracks));
 for(let i=0;i<100;i++)assert.equal(read(favorites),first);
 assert.equal(inspected,3);
 const recovered={id:'deezer:3',source:'deezer'};index.add(recovered);
 assert.deepEqual(read(favorites),[tracks[1],recovered,tracks[0]]);
 assert.deepEqual(read(favorites.slice(0,1)),[tracks[0]]);
});
test('view uses injected catalog lookup with output equal to standalone rendering',()=>{
 const t={id:'deezer:1',source:'deezer',title:'Saved',artist:'Artist',genre:'pop'},state={...createInitialState(),favorites:[t.id]};
 const args={state,catalog:[t],current:null,allGenres:['all'],challengeIds:[],challengeResponses:[]};
 const index=createCatalogIndex();index.add(t);
 assert.equal(createViews({...args,catalogLookup:index.get}).renderCollection(),createViews(args).renderCollection());
});
test('candidate filtering prepares feed and seed context once and unrelated views skip challenge pagination',()=>{
 const main=readFileSync(new URL('../app/public/main.js',import.meta.url),'utf8');
 const part=main.slice(main.indexOf('function routeCandidates('),main.indexOf('function availableCount('));
 assert.match(part,/const context=feedMatchContext\(genre\)/);assert.match(part,/matchesFeed\(track,genre,context\)/);
 assert.match(main,/if\(view==='challenges'\)challengePage=challengeLibraryPage/);
 assert.match(main,/const lookup = \(id\) => catalogIndex.get\(id\)/);
 assert.doesNotMatch(main,/catalog.find\(\(track\) => track.id/);
});
