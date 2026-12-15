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
