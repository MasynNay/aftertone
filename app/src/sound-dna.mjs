/** Sound DNA describes retained choices, never personality, listening time,
 * audio features, or a prediction. Same normalized signals as ranking;
 * raw descriptive counts are deliberately not recency/context weighted. */
import {knownArtist,signalKey} from './discovery/adaptive-ranking.mjs';
export const DNA_DIMENSIONS=Object.freeze(['artists','genres','moods']);
export const DNA_ROW_LIMIT=5;
const fields={artists:'artist',genres:'genre',moods:'mood'};
const normalizers={artists:knownArtist,genres:signalKey,moods:signalKey};
const valid=e=>typeof e?.id==='string'&&e.id.trim()&&['like','pass'].includes(e.action);
const percent=(n,d)=>d?Math.round(100*n/d):null;
const routeNames={familiar:'Comfort Zone',balanced:'New Territory',explore:'Wild Card',search:'Manual search',challenge:'Shared challenge',legacy:'Earlier / unspecified'};
function routeOf(e){
  return ['search','challenge'].includes(e.context)?e.context:
    ['familiar','balanced','explore'].includes(e.route)?e.route:'legacy';
}
function describe(rows){
  const entries=[...rows.values()];
  const identified=entries.reduce((n,e)=>n+e.kept+e.passed,0);
  const kept=entries.reduce((n,e)=>n+e.kept,0);
  const distinctKept=entries.filter(e=>e.kept>0).length;
  const leaders=entries.filter(e=>e.kept>0).sort((a,b)=>b.kept-a.kept||a.label.localeCompare(b.label)||a.key.localeCompare(b.key));
  return {identified,kept,distinct:entries.length,distinctKept,
    repeated:entries.filter(e=>e.kept>1).length,
    concentration:leaders.length?percent(leaders[0].kept,kept):null,
    leaders:leaders.slice(0,DNA_ROW_LIMIT).map(e=>({...e,share:percent(e.kept,kept)}))};
}
export function soundDNA(history=[],catalog=[]){
  const unique=new Map();
  for(const event of history)if(valid(event))unique.set(event.id,event);
  const lookup=new Map(catalog.filter(t=>t?.id).map(t=>[t.id,t]));
  const dimensions=Object.fromEntries(DNA_DIMENSIONS.map(d=>[d,new Map()]));
  const routes=Object.fromEntries(Object.entries(routeNames).map(([id,label])=>[id,{id,label,kept:0,passed:0}]));
  let kept=0;
  for(const event of unique.values()){
    const isKeep=event.action==='like';
    if(isKeep)kept++;
    routes[routeOf(event)][isKeep?'kept':'passed']++;
    const track=lookup.get(event.id);
    for(const d of DNA_DIMENSIONS){
      const field=fields[d],normalize=normalizers[d];
      const historical=typeof event[field]==='string'?event[field]:'';
      const fallback=typeof track?.[field]==='string'?track[field]:'';
      const value=normalize(historical)?historical:fallback;
      const key=normalize(value);
      if(!key)continue;
      const rows=dimensions[d];
      if(!rows.has(key))rows.set(key,{key,label:value.trim(),kept:0,passed:0});
      rows.get(key)[isKeep?'kept':'passed']++;
    }
  }
  const total=unique.size;
  return {total,kept,passed:total-kept,keepRate:percent(kept,total),smallSample:total>0&&total<10,
    dimensions:Object.fromEntries(DNA_DIMENSIONS.map(d=>[d,describe(dimensions[d])])),
    routes:Object.values(routes).map(r=>({...r,total:r.kept+r.passed})).filter(r=>r.total>0)};
}
