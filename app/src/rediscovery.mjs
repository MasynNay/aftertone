/** Read-only replay plans from the current saved order and explicit choices.
 * No last-played tracking or claim that older saves have been forgotten. */
import {buildSavedQueue} from './saved-playback.mjs';
import {knownArtist} from './discovery/adaptive-ranking.mjs';
export const REDISCOVERY_LIMIT=10;
export function rediscoveryPlans(favorites=[],catalog=[],history=[]){
  const queue=buildSavedQueue(favorites,favorites,catalog);
  const byId=new Map(catalog.filter(t=>t?.id).map(t=>[t.id,t]));
  const decisions=new Map(history.filter(e=>e?.id&&['like','pass'].includes(e.action)).map(e=>[e.id,e]));
  const artists=new Set(),variety=[];
  for(const id of queue){
    const artist=knownArtist(decisions.get(id)?.artist)||knownArtist(byId.get(id)?.artist);
    if(!artist||artists.has(artist))continue;
    artists.add(artist);variety.push(id);
  }
  const unfamiliar=queue.filter(id=>{
    const event=decisions.get(id);
    return event?.action==='like'&&event.recognized===false;
  });
  const plan=(id,name,description,ids)=>({id,name,description,available:ids.length,ids:ids.slice(0,REDISCOVERY_LIMIT)});
  return {saved:new Set(favorites).size,eligible:queue.length,plans:[
    plan('first-keeps','First Keeps','Revisit the earliest entries in your current saved order.',queue),
    plan('artist-variety','Artist Variety','One saved recording per identified artist, in saved order.',variety),
    plan('unfamiliar-keeps','Unfamiliar Keeps','Revisit songs you explicitly marked unfamiliar and kept.',unfamiliar)
  ]};
}
