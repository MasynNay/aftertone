import test from 'node:test';
import assert from 'node:assert/strict';
import {savedArtistSearchDraft} from '../app/src/saved-artist-search.mjs';
import {createViews} from '../app/public/views.js';
import {createInitialState} from '../app/src/taste.mjs';
test('artist shortcuts accept only currently saved known artists and preserve exact query',()=>{
 const favorites=['a','b','c','d','e'];
 const lookup=id=>({a:{artist:'  Beyoncé & Friends  '},b:{artist:'Unknown artist'},c:{artist:'a'.repeat(91)},d:{artist:'A\nB'},e:{artist:'Various artists'},f:{artist:'Other'}}[id]);
 assert.equal(savedArtistSearchDraft('a',favorites,lookup),'Beyoncé & Friends');
 for(const id of ['b','c','d','e','f','missing'])assert.equal(savedArtistSearchDraft(id,favorites,lookup),'');
 assert.deepEqual(favorites,['a','b','c','d','e']);
});
test('collection artist shortcut escapes label, excludes placeholders and hides in shared challenges',()=>{
 const tracks=[{id:'deezer:1',title:'Song',artist:'<Artist>',source:'deezer'},{id:'deezer:2',title:'Other',artist:'Unknown artist',source:'deezer'}];
 const state={...createInitialState(),favorites:tracks.map(t=>t.id)};
 const before=JSON.stringify(state);
 const args={state,catalog:tracks,current:null,allGenres:['all'],challengeIds:[],challengeResponses:[]};
 const markup=createViews(args).renderCollection();
 assert.equal((markup.match(/data-action="saved-artist-search"/g)||[]).length,1);
 assert.match(markup,/aria-label="Prepare search for &lt;Artist&gt;"/);
 assert.doesNotMatch(markup,/<Artist>/);
 assert.doesNotMatch(createViews({...args,challengeIds:['deezer:1']}).renderCollection(),/data-action="saved-artist-search"/);
 assert.equal(JSON.stringify(state),before);
});

test('collection view remains compatible when optional challenge data is omitted',()=>{
 const track={id:'deezer:1',title:'Song',artist:'Artist',source:'deezer'};
 const state={...createInitialState(),favorites:[track.id]};
 assert.match(createViews({state,catalog:[track],current:null,allGenres:['all']}).renderCollection(),/data-action="saved-artist-search"/);
});
