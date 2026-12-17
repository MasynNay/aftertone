import test from 'node:test';
import assert from 'node:assert/strict';
import {discoveryAtlas,atlasEvidenceGraph,atlasConnectionHistory,atlasBridgeSearchDraft,ATLAS_BRIDGE_GENRE_LIMIT,ATLAS_BRIDGE_ARTIST_LIMIT,ATLAS_GRAPH_LIMIT,ATLAS_PAIR_LIMIT,ATLAS_SAMPLE_LIMIT} from '../app/src/discovery-atlas.mjs';
import {createViews} from '../app/public/views.js';
import {createInitialState,restoreLastChoice} from '../app/src/taste.mjs';
const e=(id,extra={})=>({id,action:'like',artist:'Beyoncé',genre:'Póp',title:'Song '+id,...extra});
test('atlas counts distinct retained decisions, normalizes labels and prioritizes history metadata',()=>{
 const history=[e('a'),e('b',{artist:'Beyonce',genre:'Pop',action:'pass'}),e('a',{action:'pass'}),e('c',{artist:'Unknown artist',genre:'unknown',title:null}),e('d',{genre:'unknown'}),e('skip',{action:'skip'})];
 const catalog=[{id:'a',artist:'Wrong artist',genre:'Rock'},{id:'c',artist:'Artist C',genre:'Jazz',title:'Recovered title'}];
 const before=JSON.stringify({history,catalog}),result=discoveryAtlas(history,catalog);
 assert.equal(result.decisions,4);assert.equal(result.withArtist,4);assert.equal(result.withGenre,3);assert.equal(result.withBoth,3);
 assert.equal(result.totalPairs,2);assert.equal(result.rows[0].keeps,0);assert.equal(result.rows[0].passes,2);
 assert.equal(result.rows[1].samples[0].title,'Recovered title');assert.equal(JSON.stringify({history,catalog}),before);
});
test('atlas bounds displayed pairs and samples without hiding coverage or manufacturing missing evidence',()=>{
 const many=Array.from({length:40},(_,i)=>e('pair'+i,{artist:'Artist '+i,genre:'Rock'}));
 const repeated=Array.from({length:8},(_,i)=>e('repeat'+i,{title:null}));
 const missing=e('unknown',{artist:'Various artists',genre:'all',title:null});
 const result=discoveryAtlas([...many,...repeated,missing]);
 assert.equal(result.totalPairs,41);assert.equal(result.rows.length,ATLAS_PAIR_LIMIT);
 assert.equal(result.rows[0].total,8);assert.equal(result.rows[0].samples.length,ATLAS_SAMPLE_LIMIT);
 assert.ok(result.rows[0].samples.every(s=>s.title===null));
 assert.equal(result.withBoth,48);assert.equal(result.decisions,49);
 assert.deepEqual(discoveryAtlas([],[]).rows,[]);
});
test('atlas view uses escaped observed labels, native disclosures and updates after undo',()=>{
 const state={...createInitialState(),history:[e('a',{artist:'<Artist>',genre:'Rock',title:'<script>'})]};
 const args={state,catalog:[],current:null,allGenres:['all']};
 const before=JSON.stringify(state),markup=createViews(args).renderTaste();
 assert.match(markup,/id="discovery-atlas-heading" tabindex="-1"/);
 assert.match(markup,/1 of 1 retained choices have both artist and genre details/);
 assert.match(markup,/<details class="atlas-connection" data-key="[^"]+"><summary>/);
 assert.match(markup,/&lt;Artist&gt;/);assert.match(markup,/&lt;script&gt;/);
 assert.doesNotMatch(markup,/<Artist>|<script>/);
 assert.equal(JSON.stringify(state),before);
 const undone=createViews({...args,state:restoreLastChoice(state)}).renderTaste();
 assert.match(undone,/No artist–genre connections yet/);
 assert.doesNotMatch(undone,/<details class="atlas-connection"/);
});

test('atlas UTC windows apply to latest retained identity, exclude future and undated observations',()=>{
 const now=Date.UTC(2026,11,11,12),start=Date.UTC(2026,11,5);
 const history=[e('boundary',{at:start}),e('old',{at:start-1}),e('future',{at:now+1}),e('undated',{at:null}),
   e('changed',{at:start,action:'like'}),e('changed',{at:now,action:'pass'}),e('today',{at:now})];
 const before=JSON.stringify(history);
 const result=discoveryAtlas(history,[],{period:'7',now});
 assert.equal(result.from,'2026-12-05');assert.equal(result.to,'2026-12-11');
 assert.equal(result.totalRetained,6);assert.equal(result.decisions,3);assert.equal(result.outside,3);assert.equal(result.undated,2);
 assert.equal(result.rows[0].keeps,2);assert.equal(result.rows[0].passes,1);
 const keeps=discoveryAtlas(history,[],{period:'7',direction:'like',now});
 assert.equal(keeps.decisions,2);assert.equal(keeps.otherDirection,1);
 assert.equal(discoveryAtlas(history,[],{period:'30',direction:'pass',now}).decisions,1);
 assert.equal(discoveryAtlas(history,[],{period:'all',now}).decisions,6);
 assert.equal(discoveryAtlas(history,[],{period:'invalid',direction:'invalid',now}).decisions,6);
 assert.equal(JSON.stringify(history),before);
});
test('atlas filters render their own selected state without changing journal or recap controls',()=>{
 const state={...createInitialState(),history:[e('a',{at:Date.now(),action:'pass'})]};
 const before=JSON.stringify(state);
 const markup=createViews({state,catalog:[],current:null,allGenres:['all'],atlasPeriod:'7',atlasDirection:'pass',recapPeriod:'all',journalFilter:'like'}).renderTaste();
 assert.match(markup,/data-action="atlas-period" data-value="7" aria-pressed="true"/);
 assert.match(markup,/data-action="atlas-direction" data-value="pass" aria-pressed="true"/);
 assert.match(markup,/1 choices · 0 Keep · 1 Pass/);
 assert.match(markup,/data-action="recap-period" data-period="all" aria-pressed="true"/);
 assert.match(markup,/data-action="journal-filter" data-filter="like" aria-pressed="true"/);
 assert.equal(JSON.stringify(state),before);
});

test('graph groups only observed edges, shares nodes, and exposes label provenance',()=>{
 const history=[e('a',{artist:'Artist A',genre:'Rock'}),e('b',{artist:'Artist A',genre:'Jazz'}),e('c',{artist:'Artist B',genre:'Rock'}),e('d',{artist:'Artist A',genre:'unknown',action:'pass'}),e('missing',{artist:'unknown',genre:'unknown'})];
 const model=discoveryAtlas(history,[{id:'d',artist:'Wrong Artist',genre:'Rock'}]);
 const before=JSON.stringify(model),key=model.rows[0].key;
 const graph=atlasEvidenceGraph(model,key);
 assert.equal(graph.left.length,2);assert.equal(graph.right.length,2);assert.equal(graph.edges.length,3);
 assert.equal(graph.represented,4);assert.equal(graph.selected.total,2);
 assert.equal(graph.selected.historyLabels,1);assert.equal(graph.selected.catalogLabels,1);
 assert.equal(graph.edges.filter(x=>x.selected).length,1);
 assert.ok(graph.edges.every(x=>Number.isFinite(x.y1)&&Number.isFinite(x.y2)&&x.width>=2&&x.width<=6));
 assert.equal(graph.edges[0].y1,graph.edges.find(x=>x.genre==='Jazz').y1);
 assert.equal(graph.edges[0].y2,graph.edges.find(x=>x.artist==='Artist B').y2);
 assert.equal(JSON.stringify(model),before);
 assert.equal(atlasEvidenceGraph(model,'absent').selected,null);
});
test('graph cap and node namespaces are exact, with no invented edges or invalid coordinates',()=>{
 const history=Array.from({length:25},(_,i)=>e('id'+i,{artist:'Name '+i,genre:'Name '+i}));
 const model=discoveryAtlas(history),graph=atlasEvidenceGraph(model);
 assert.equal(graph.edges.length,ATLAS_GRAPH_LIMIT);
 assert.equal(graph.omitted,25-ATLAS_GRAPH_LIMIT);
 assert.equal(graph.left.length,ATLAS_GRAPH_LIMIT);assert.equal(graph.right.length,ATLAS_GRAPH_LIMIT);
 assert.equal(graph.represented,ATLAS_GRAPH_LIMIT);
 assert.ok(graph.edges.every(edge=>edge.y1>=0&&edge.y1<=graph.height&&edge.y2>=0&&edge.y2<=graph.height));
 assert.deepEqual(atlasEvidenceGraph(discoveryAtlas([])).edges,[]);
});
test('graph selection renders actual evidence with escaped labels and a native equivalent control',()=>{
 const state={...createInitialState(),history:[e('a',{artist:'<Artist "A">',genre:'Rock',title:'<script>',action:'pass',at:Date.now()})]};
 const model=discoveryAtlas(state.history),key=model.rows[0].key;
 const args={state,catalog:[],current:null,allGenres:['all'],atlasSelectedKey:key};
 const before=JSON.stringify(state),markup=createViews(args).renderTaste();
 assert.match(markup,/class="atlas-network" aria-hidden="true" focusable="false"/);
 assert.match(markup,/class="atlas-edge is-selected"/);
 assert.match(markup,/data-action="atlas-edge" data-key="[^"]+" aria-pressed="true" aria-controls="atlas-edge-evidence"/);
 assert.match(markup,/Both labels retained in history: 1; at least one label recovered from loaded catalog: 0/);
 assert.match(markup,/&lt;script&gt;/);assert.doesNotMatch(markup,/<script>|<Artist /);
 const filtered=createViews({...args,atlasDirection:'like'}).renderTaste();
 assert.doesNotMatch(filtered,/class="atlas-network"|class="atlas-edge is-selected"/);
 assert.equal(JSON.stringify(state),before);
});

test('genre bridges use all filtered pairs, not the truncated graph or evidence list',()=>{
 const history=Array.from({length:20},(_,i)=>e('solo'+i,{artist:'Solo '+i,genre:'Genre '+i}));
 for(let i=0;i<20;i++)history.push(e('extra'+i,{artist:'Solo '+i,genre:'Genre '+i}));
 history.push(e('a',{artist:'Alpha',genre:'JAZZ',action:'like'}),e('b',{artist:'Beta',genre:'Jazz',action:'pass'}));
 const before=JSON.stringify(history),model=discoveryAtlas(history),bridge=model.bridges.groups[0];
 assert.equal(model.rows.length,16);assert.ok(!model.rows.some(row=>row.genreKey==='jazz'));
 assert.equal(model.bridges.totalGenres,1);assert.equal(bridge.artistCount,2);assert.equal(bridge.total,2);
 assert.equal(bridge.keeps,1);assert.equal(bridge.passes,1);assert.equal(bridge.key,'jazz');
 assert.equal(atlasBridgeSearchDraft(model,'jazz','alpha'),'Alpha');
 assert.equal(atlasBridgeSearchDraft(model,'jazz','missing'),'');
 assert.equal(atlasBridgeSearchDraft(discoveryAtlas(history,[],{direction:'like'}),'jazz','alpha'),'');
 assert.equal(JSON.stringify(history),before);
});
test('bridge genre and artist limits disclose full counts; unsafe and stale search drafts are refused',()=>{
 const history=[];
 for(let g=0;g<9;g++)for(let a=0;a<9;a++)history.push(e(g+':'+a,{genre:'Group '+g,artist:'Artist '+a}));
 const model=discoveryAtlas(history);
 assert.equal(model.bridges.totalGenres,9);assert.equal(model.bridges.groups.length,ATLAS_BRIDGE_GENRE_LIMIT);
 assert.ok(model.bridges.groups.every(g=>g.artistCount===9&&g.total===9&&g.artists.length===ATLAS_BRIDGE_ARTIST_LIMIT));
 const group=model.bridges.groups[0];
 assert.equal(atlasBridgeSearchDraft(model,group.key,'artist 8'),'');
 const invalid=discoveryAtlas([e('a',{artist:'A'.repeat(91)}),e('b',{artist:'Bad'+String.fromCharCode(10)+'Name'}),e('c',{artist:'Good'})]);
 for(const row of invalid.bridges.groups[0].artists){
  assert.equal(atlasBridgeSearchDraft(invalid,'pop',row.artistKey),row.artist==='Good'?'Good':'');
 }
});
test('bridge controls render observed evidence, escape labels and hide search during shared challenges',()=>{
 const state={...createInitialState(),history:[e('a',{artist:'<Alpha>',genre:'Rock',title:'<Track>'}),e('b',{artist:'Beta',genre:'Rock',action:'pass'})]};
 const args={state,catalog:[],current:null,allGenres:['all'],atlasBridgeKey:'rock'};
 const before=JSON.stringify(state),markup=createViews(args).renderTaste();
 assert.match(markup,/data-action="atlas-bridge" data-key="rock" aria-pressed="true"/);
 assert.match(markup,/Rock · 2 artists/);
 assert.match(markup,/data-action="atlas-bridge-search" data-genre="rock"/);
 assert.match(markup,/&lt;Alpha&gt;/);assert.match(markup,/&lt;Track&gt;/);
 assert.doesNotMatch(markup,/<Alpha>|<Track>/);
 const challenge=createViews({...args,challengeIds:['deezer:1']}).renderTaste();
 assert.doesNotMatch(challenge,/data-action="atlas-bridge-search"/);
 const filtered=createViews({...args,atlasDirection:'like'}).renderTaste();
 assert.doesNotMatch(filtered,/data-action="atlas-bridge-search"/);
 assert.match(filtered,/No shared genres in this selection yet/);
 assert.equal(JSON.stringify(state),before);
});

test('connection history compares adjacent UTC windows without overlapping or reviving overwritten choices',()=>{
 const now=Date.UTC(2026,11,15,12),start=Date.UTC(2026,11,9),prior=Date.UTC(2026,11,2);
 const history=[e('start',{at:start}),e('prior',{at:prior,action:'pass'}),e('previous-end',{at:start-1}),
   e('old',{at:prior-1}),e('future',{at:now+1}),e('unknown',{at:null}),
   e('changed',{at:prior,action:'like'}),e('changed',{at:now,action:'pass'}),
   e('fallback',{artist:'unknown',genre:'unknown',at:now}),e('other',{artist:'Other',at:now}),
   e('missing',{artist:'unknown',genre:'unknown',at:now})];
 const catalog=[{id:'fallback',artist:'Beyonce',genre:'Pop'}],before=JSON.stringify({history,catalog});
 const key=discoveryAtlas(history,catalog).rows[0].key;
 const result=atlasConnectionHistory(history,catalog,key,{period:'7',now});
 assert.equal(result.current.from,'2026-12-09');assert.equal(result.current.to,'2026-12-15');
 assert.equal(result.previous.from,'2026-12-02');assert.equal(result.previous.to,'2026-12-08');
 assert.equal(result.current.total,3);assert.equal(result.current.keeps,2);assert.equal(result.current.passes,1);
 assert.equal(result.current.allChoices,5);assert.equal(result.current.identifiedChoices,4);
 assert.equal(result.current.historyLabels,2);assert.equal(result.current.catalogLabels,1);
 assert.equal(result.previous.total,2);assert.equal(result.previous.keeps,1);assert.equal(result.previous.passes,1);
 assert.equal(result.pairUndated,2);assert.equal(result.pairOutside,1);assert.equal(result.undated,2);
 assert.deepEqual(result.change,{total:1,keeps:1,passes:0});
 assert.equal(result.current.keepRate,67);assert.equal(result.previous.keepRate,50);
 assert.equal(JSON.stringify({history,catalog}),before);
});
test('connection history handles sparse windows, unknown pairs and broader date ranges honestly',()=>{
 const now=Date.UTC(2026,11,15,12);
 const history=[e('a',{at:now-10*86400000}),e('b',{at:null,action:'pass'})];
 const key=discoveryAtlas(history).rows[0].key;
 const week=atlasConnectionHistory(history,[],key,{period:'7',now});
 assert.equal(week.current.total,0);assert.equal(week.current.keepRate,null);
 assert.equal(week.previous.total,1);assert.equal(week.previous.keepRate,100);
 assert.equal(week.pairUndated,1);
 const month=atlasConnectionHistory(history,[],key,{period:'30',now});
 assert.equal(month.current.total,1);assert.equal(month.previous.total,0);
 assert.equal(month.previous.keepRate,null);
 assert.equal(atlasConnectionHistory(history,[],'invalid',{now}),null);
 assert.equal(atlasConnectionHistory(history,[],key,{period:'invalid',now}).days,7);
 assert.equal(atlasConnectionHistory([e('b',{at:null})],[],key,{now}).current.keepRate,null);
});
test('connection history UI shows independent windows and escaped labels only for selected evidence',()=>{
 const state={...createInitialState(),history:[e('a',{artist:'<Artist>',genre:'Rock',at:Date.now()}),e('b',{artist:'<Artist>',genre:'Rock',at:Date.now(),action:'pass'})]};
 const model=discoveryAtlas(state.history),args={state,catalog:[],current:null,allGenres:['all'],atlasSelectedKey:model.rows[0].key,atlasPeriod:'all',atlasDirection:'like',atlasHistoryPeriod:'30'};
 const before=JSON.stringify(state),markup=createViews(args).renderTaste();
 assert.match(markup,/id="atlas-history-heading"/);
 assert.match(markup,/data-action="atlas-history-period" data-value="30" aria-pressed="true"/);
 assert.match(markup,/1 Keep · 1 Pass · 50% Keep/);
 assert.match(markup,/Includes both Keep and Pass regardless of the Atlas browsing filters/);
 assert.match(markup,/No recorded choices for this connection in this window/);
 assert.match(markup,/&lt;Artist&gt;/);assert.doesNotMatch(markup,/<Artist>/);
 assert.doesNotMatch(createViews({...args,atlasSelectedKey:''}).renderTaste(),/id="atlas-history-heading"/);
 assert.equal(JSON.stringify(state),before);
});

test('large synthetic Atlas history retains complete totals while graph, bridge and comparison displays stay bounded',()=>{
 const now=Date.UTC(2026,11,15,12);
 const history=Array.from({length:10000},(_,i)=>e('large-'+i,{
   artist:'Artist '+(i%250),genre:'Genre '+Math.floor(i/250),
   action:i%4===0?'pass':'like',at:now-(i%50)*86400000
 }));
 const model=discoveryAtlas(history,[],{now});
 assert.equal(model.totalRetained,10000);assert.equal(model.withBoth,10000);
 assert.equal(model.totalPairs,10000);assert.equal(model.rows.length,ATLAS_PAIR_LIMIT);
 assert.equal(model.bridges.totalGenres,40);assert.equal(model.bridges.groups.length,ATLAS_BRIDGE_GENRE_LIMIT);
 assert.ok(model.bridges.groups.every(g=>g.artistCount===250&&g.total===250&&g.artists.length===ATLAS_BRIDGE_ARTIST_LIMIT));
 const graph=atlasEvidenceGraph(model);
 assert.equal(graph.edges.length,ATLAS_GRAPH_LIMIT);assert.equal(graph.omitted,10000-ATLAS_GRAPH_LIMIT);
 const comparison=atlasConnectionHistory(history,[],model.rows[0].key,{period:'30',now});
 assert.equal(comparison.current.allChoices,6000);assert.equal(comparison.previous.allChoices,4000);
 assert.equal(comparison.current.total+comparison.previous.total,1);
 assert.equal(comparison.current.identifiedChoices,6000);
 assert.equal(comparison.previous.identifiedChoices,4000);
});
