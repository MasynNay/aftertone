import test from 'node:test';
import assert from 'node:assert/strict';
import {discoveryMissions} from '../app/src/discovery-missions.mjs';
import {createInitialState,recordChoice,restoreLastChoice} from '../app/src/taste.mjs';
import {createViews} from '../app/public/views.js';
const now=Date.UTC(2026,11,8,12),start=Date.UTC(2026,11,2);
const e=(id,extra={})=>({id,action:'like',context:'discovery',route:'balanced',at:now,...extra});
test('missions count latest distinct explicit discovery choices in inclusive UTC windows only',()=>{
 const history=[e('a',{at:start}),e('b',{at:start-1}),e('c',{at:now+1}),e('d',{at:null}),
 e('s',{context:'search'}),e('h',{context:'challenge'}),e('l',{context:undefined}),
 e('x',{route:'explore'}),e('x',{action:'pass',route:'explore'}),e('skip',{action:'skip'})];
 const snapshot=JSON.stringify(history),r=discoveryMissions(history,[],{now});
 assert.equal(r.from,'2026-12-02');assert.equal(r.to,'2026-12-08');
 assert.equal(r.decisions,2);assert.equal(r.undated,2);assert.equal(r.excludedContext,3);
 assert.equal(r.cards[3].value,1);
 assert.equal(discoveryMissions(history,[],{now,period:'today'}).decisions,1);
 assert.equal(JSON.stringify(history),snapshot);
});
test('missions normalize identified artist and genre evidence and disclose missing metadata',()=>{
 const history=[e('a',{artist:'Beyoncé',genre:'Póp'}),e('b',{artist:'Beyonce',genre:'Pop'}),
 e('c',{artist:'Unknown artist',genre:'fresh'}),e('d',{action:'pass'})];
 const catalog=[{id:'a',artist:'Wrong',genre:'Jazz'},{id:'c',artist:'Recovered',genre:'Rock'}];
 const r=discoveryMissions(history,catalog,{now});
 assert.equal(r.cards[1].value,2);assert.equal(r.cards[2].value,2);
 assert.equal(r.unknownArtist,1);assert.equal(r.unknownGenre,1);
});
test('goals are capped visually, reflect Undo and never manufacture unlocks',()=>{
 let state=createInitialState();
 for(let i=0;i<5;i++)state=recordChoice(state,e('deezer:'+i,{action:'pass'}));
 const r=discoveryMissions(state.history,[],{now});
 assert.equal(r.cards[0].complete,true);assert.equal(r.cards[0].progress,5);
 assert.equal(discoveryMissions(restoreLastChoice(state).history,[],{now}).cards[0].complete,false);
 assert.equal(discoveryMissions([...state.history,e('six')],[],{now}).cards[0].progress,5);
 assert.ok(discoveryMissions([],[],{now}).cards.every(c=>!c.complete&&c.progress===0));
});
test('mission controls display selected goal and coverage without changing state',()=>{
 const state={...createInitialState(),history:[e('a',{at:Date.now()})]};
 const before=JSON.stringify(state);
 const args={state,catalog:[],current:null,allGenres:['all'],challengeIds:[],challengeResponses:[]};
 const html=createViews({...args,activeMission:'five-choices'}).renderTaste();
 assert.match(html,/id="missions-heading"/);
 assert.match(html,/Selected goal: Five discoveries · 1\/5/);
 assert.match(html,/Artist details: 0\/1; genre details: 0\/1/);
 assert.match(html,/data-value="five-choices" aria-pressed="true"/);
 assert.match(html,/progress aria-label="Five discoveries progress" max="5" value="1"/);
 assert.match(createViews(args).renderTaste(),/No mission selected/);
 assert.equal(JSON.stringify(state),before);
});

test('discovery goal context follows actual evidence and never exposes challenge or blind song metadata',()=>{
 const state={...createInitialState(),blind:true,history:[e('a',{at:Date.now(),title:'PRIVATE SONG',artist:'PRIVATE ARTIST'})]};
 const args={state,catalog:[],current:null,allGenres:['all'],challengeIds:[],challengeResponses:[],activeMission:'five-choices'};
 const render=(extra={})=>createViews({...args,...extra}).renderDiscovery();
 const section=html=>html.match(/<section class="mission-context"[\s\S]*?<\/section>/)?.[0]||'';
 const normal=section(render());
 assert.match(normal,/1\/5 · Last 7 days UTC/);
 assert.doesNotMatch(normal,/PRIVATE SONG|PRIVATE ARTIST/);
 assert.match(section(render({searchQuery:'Artist'})),/Manual search does not count/);
 assert.match(section(render({activeMission:'wild-card'})),/Only Wild Card choices count/);
 assert.match(section(render({activeMission:''})),/Choose a discovery goal/);
 assert.equal(section(render({challengeIds:['deezer:123']})),'');
 assert.match(section(render({state:restoreLastChoice(state)})),/0\/5/);
 assert.doesNotMatch(section(render({activeMission:'invalid'})),/Selected goal progress/);
});
