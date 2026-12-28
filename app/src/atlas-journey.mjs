/** A reversible, tab-only route of explicitly chosen bridge artists.
 * Stops are snapshots of user-selected drafts, not recommendations or proof
 * of current evidence. Changing Atlas lenses never deletes a chosen stop.
 */
import {atlasBridgeSearchDraft} from './discovery-atlas.mjs';
import {knownArtist} from './discovery/adaptive-ranking.mjs';
export const ATLAS_JOURNEY_LIMIT=5;
const safeDraft=value=>typeof value==='string'&&value===value.trim()&&value.length<=90&&
  !/[\u0000-\u001f\u007f]/.test(value)&&knownArtist(value)?value:'';

export function atlasJourneyAdd(plan,model,genreKey,artistKey){
  if(plan.length>=ATLAS_JOURNEY_LIMIT||plan.some(stop=>stop.key===artistKey))return plan;
  const artist=atlasBridgeSearchDraft(model,genreKey,artistKey);
  const group=model?.bridges?.groups.find(item=>item.key===genreKey);
  if(!safeDraft(artist)||!group||knownArtist(artist)!==artistKey)return plan;
  return [...plan,{key:artistKey,artist,genre:group.genre}];
}

export function atlasJourneyEdit(plan,key,operation){
  const index=plan.findIndex(stop=>stop.key===key);
  if(index<0)return plan;
  if(operation==='remove')return plan.filter((_,i)=>i!==index);
  if(operation==='toggle-completed')return plan.map((stop,i)=>i===index?{...stop,completed:!stop.completed}:stop);
  const step=operation==='up'?-1:operation==='down'?1:0;
  const target=index+step;
  if(!step||target<0||target>=plan.length)return plan;
  const next=[...plan];
  [next[index],next[target]]=[next[target],next[index]];
  return next;
}

export function atlasJourneyDraft(plan,key){
  const stop=plan.find(item=>item.key===key);
  return stop&&knownArtist(stop.artist)===stop.key?safeDraft(stop.artist):'';
}

/** Export only explicit route labels and self-reported completion. The
 * preview and download share this exact projection. No track identifiers,
 * timestamps, saved profile, provider URLs or internal normalized keys. */
export function atlasJourneyExport(plan){
  if(!Array.isArray(plan)||!plan.length||plan.length>ATLAS_JOURNEY_LIMIT)return null;
  const seen=new Set(),stops=[];
  for(const stop of plan){
    if(!stop||seen.has(stop.key)||!atlasJourneyDraft(plan,stop.key)||
      typeof stop.genre!=='string'||!stop.genre.trim()||stop.genre.length>30||
      /[\u0000-\u001f\u007f]/.test(stop.genre))return null;
    seen.add(stop.key);
    stops.push({artist:stop.artist,genre:stop.genre,completed:stop.completed===true});
  }
  return {format:'aftertone-journey',version:1,stops};
}

/** Clear is a one-step reversible operation, independent of saved progress.
 * The caller discards this snapshot when a new stop is added. */
export function atlasJourneyReset(plan){
  return plan.length?{plan:[],undo:plan.map(stop=>({...stop}))}:{plan,undo:null};
}
export function atlasJourneyUndoReset(plan,undo){
  if(plan.length||!Array.isArray(undo)||!undo.length||undo.length>ATLAS_JOURNEY_LIMIT)return {plan,undo};
  // Undo restores in-memory stops, not an exported/imported file; a label
  // that cannot be exported must not make the original route unrecoverable.
  if(undo.some(stop=>!stop||!atlasJourneyDraft(undo,stop.key))||new Set(undo.map(stop=>stop.key)).size!==undo.length)return {plan,undo};
  return {plan:undo.map(stop=>({...stop})),undo:null};
}
