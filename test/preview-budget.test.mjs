import test from 'node:test';
import assert from 'node:assert/strict';
import {previewBudget,completeBudgetPreview,budgetLabel} from '../app/src/discovery/preview-budget.mjs';
import {createViews} from '../app/public/views.js';
import {createInitialState} from '../app/src/taste.mjs';
import {readFileSync} from 'node:fs';
test('default unlimited and invalid limits never stop continuous listening',()=>{
 let b=previewBudget(999);for(let i=0;i<50;i++)b=completeBudgetPreview(b);
 assert.equal(b.completed,50);assert.equal(b.reached,false);assert.equal(b.limit,0);
});
test('finite budget stops exactly on its limit, is immutable and resets explicitly',()=>{
 const first=previewBudget(5);let b=first;
 for(let i=1;i<=5;i++){b=completeBudgetPreview(b);assert.equal(b.reached,i===5);}
 assert.equal(completeBudgetPreview(b),b);assert.equal(first.completed,0);
 assert.match(budgetLabel(b),/Limit reached/);assert.equal(previewBudget(b.limit).completed,0);
});
test('limit controls are tab-only, accessible and absent from shared challenges',()=>{
 const track={id:'deezer:1',title:'Fixture',artist:'Artist',source:'deezer',genre:'pop'};
 const args={state:createInitialState(),catalog:[track],current:track,allGenres:['all','pop'],challengeIds:[],challengeResponses:[],feed:{previewBudget:previewBudget(10)}};
 const html=createViews(args).renderDiscovery();
 assert.match(html,/label for="preview-budget"/);assert.match(html,/value="10" selected/);
 assert.match(html,/0 of 10 automatic previews completed/);
 assert.doesNotMatch(createViews({...args,challengeIds:[track.id]}).renderDiscovery(),/id="preview-budget"/);
});
test('budget completion only occurs at guarded automatic preview boundary',()=>{
 const src=readFileSync(new URL('../app/public/main.js',import.meta.url),'utf8');
 const complete=src.slice(src.indexOf('function completePreview()'),src.indexOf('function togglePreviewMode()'));
 assert.match(complete,/!continuousListening/);assert.match(complete,/challengeIds.length/);
 assert.match(complete,/listeningBudget=completeBudgetPreview\(listeningBudget\)/);
 assert.match(complete,/if\(listeningBudget.reached\)\{[\s\S]*?continuousListening=false;[\s\S]*?stopAudio\(\);updatePlaybackView\(\);[\s\S]*?return;/);
 assert.doesNotMatch(complete,/recordDecision|persist\(|recordChoice/);
 assert.equal((src.match(/completeBudgetPreview\(listeningBudget\)/g)||[]).length,1);
});
