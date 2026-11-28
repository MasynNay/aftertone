/** A transparent, read-only projection of the same adaptive preference
 * evidence used by the ranking engine. Scores are not probabilities. */
import {buildPreferenceProfile,knownArtist,signalKey,affinity} from './discovery/adaptive-ranking.mjs';
export const PROFILE_DIMENSIONS=Object.freeze(['artists','genres','moods']);
export const PROFILE_DIRECTIONS=Object.freeze(['all','positive','negative']);
const fields={artists:'artist',genres:'genre',moods:'mood'};
const normalize={artists:knownArtist,genres:signalKey,moods:signalKey};
const modes=[{id:'familiar',name:'Comfort Zone',detail:'More weight on established artist and genre signals.'},
  {id:'balanced',name:'New Territory',detail:'Balances preference signals with unfamiliar genres.'},
  {id:'explore',name:'Wild Card',detail:'Prioritizes unfamiliar performers and genres.'}];
export function discoveryProfile({history=[],catalog=[],dimension='artists',direction='all',mode='balanced'}={}){
  const profile=buildPreferenceProfile(history,catalog);
  const byId=new Map(catalog.filter(t=>t?.id).map(t=>[t.id,t]));
  const selected=PROFILE_DIMENSIONS.includes(dimension)?dimension:'artists';
  const filter=PROFILE_DIRECTIONS.includes(direction)?direction:'all';
  const labels=Object.fromEntries(PROFILE_DIMENSIONS.map(d=>[d,new Map()]));
  const coverage={artists:0,genres:0,moods:0};
  const paths=modes.map(m=>({...m,keeps:0,passes:0}));
  let searches=0,challenges=0,legacy=0;
  for(const e of profile.events){
    const track=byId.get(e.id);
    for(const d of PROFILE_DIMENSIONS){
      const field=fields[d],key=normalize[d](e[field])||normalize[d](track?.[field]);
      if(!key)continue;
      coverage[d]++;
      const label=normalize[d](e[field])?e[field]:track[field];
      if(!labels[d].has(key))labels[d].set(key,String(label).trim());
    }
    if(e.context==='search')searches++;
    else if(e.context==='challenge')challenges++;
    else{
      const path=paths.find(p=>p.id===e.route);
      if(path)path[e.action==='like'?'keeps':'passes']++;
      else legacy++;
    }
  }
  const rows=Object.fromEntries(PROFILE_DIMENSIONS.map(d=>[d,[...profile[d]].map(([key,row])=>{
    const score=affinity(row),weight=row.likeWeight+row.passWeight;
    return {key,label:labels[d].get(key)||key,keeps:row.keeps,passes:row.passes,score,
      evidence:weight>=5?'Established':weight>=2?'Developing':'Early evidence'};
  }).sort((a,b)=>Math.abs(b.score)-Math.abs(a.score)||b.keeps+b.passes-a.keeps-a.passes||a.label.localeCompare(b.label))]));
  const filtered=rows[selected].filter(r=>filter==='positive'?r.score>0:filter==='negative'?r.score<0:true);
  return {total:profile.events.length,kept:profile.events.filter(e=>e.action==='like').length,
    coverage,counts:Object.fromEntries(PROFILE_DIMENSIONS.map(d=>[d,rows[d].length])),
    dimension:selected,direction:filter,rows:filtered.slice(0,12),matching:filtered.length,
    paths:paths.map(p=>({...p,active:p.id===mode,total:p.keeps+p.passes})),searches,challenges,legacy};
}
