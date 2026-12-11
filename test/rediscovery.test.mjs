import test from 'node:test';
import assert from 'node:assert/strict';
import {rediscoveryPlans,REDISCOVERY_LIMIT} from '../app/src/rediscovery.mjs';
import {createInitialState} from '../app/src/taste.mjs';
import {createViews} from '../app/public/views.js';
const t=(id,artist,source='deezer')=>({id,artist,source,title:'Song '+id});
test('rediscovery respects current saved order, audio candidates, deduplication and bounds',()=>{
  const catalog=Array.from({length:15},(_,i)=>t('deezer:'+i,'Artist '+i));
  catalog.push(t('youtube:x','Video','youtube'),t('deezer:unsaved','Unsaved'));
  const favorites=['missing','youtube:x',...catalog.slice(0,15).map(t=>t.id),'deezer:0'];
  const before=JSON.stringify({favorites,catalog});
  const r=rediscoveryPlans(favorites,catalog);
  assert.equal(r.saved,17);assert.equal(r.eligible,15);
  assert.deepEqual(r.plans[0].ids,catalog.slice(0,REDISCOVERY_LIMIT).map(t=>t.id));
  assert.equal(r.plans[0].available,15);
  assert.equal(JSON.stringify({favorites,catalog}),before);
});
test('artist variety uses normalized known names and historical evidence, never invented artists',()=>{
  const catalog=[t('a','Beyoncé'),t('b','Beyonce'),t('c','Unknown artist'),t('d','Different')];
  const h=[{id:'d',action:'like',artist:'Beyoncé'}];
  const r=rediscoveryPlans(['a','b','c','d'],catalog,h);
  assert.deepEqual(r.plans[1].ids,['a']);
});
test('unfamiliar keeps use latest deliberate choice and explicit false recognition',()=>{
  const catalog=['a','b','c','d'].map(id=>t(id,id));
  const h=[{id:'a',action:'like',recognized:false},{id:'b',action:'like',recognized:null},
    {id:'c',action:'like',recognized:false},{id:'c',action:'pass',recognized:false},
    {id:'d',action:'like',recognized:true}];
  assert.deepEqual(rediscoveryPlans(['a','b','c','d'],catalog,h).plans[2].ids,['a']);
  assert.equal(rediscoveryPlans([],catalog,h).plans.every(p=>p.ids.length===0),true);
});
test('Collection displays bounded escaped rediscovery previews and honest disabled controls',()=>{
  const catalog=[{id:'deezer:1',title:'<unsafe>',artist:'Artist',source:'deezer'}];
  const state={...createInitialState(),favorites:['deezer:1']};
  const args={state,catalog,current:null,allGenres:['all'],challengeIds:[],challengeResponses:[]};
  const html=createViews(args).renderCollection();
  assert.match(html,/id="rediscovery-heading"/);assert.match(html,/&lt;unsafe&gt;/);
  assert.doesNotMatch(html,/<unsafe>/);
  assert.match(html,/data-rediscovery="unfamiliar-keeps" disabled/);
});
