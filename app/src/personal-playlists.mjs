/** Personal playlists are ordered references to saved track IDs, not media.
 * Removing a favorite does not destroy its playlist membership. Re-keeping
 * it restores availability. Explicit playlist edits are atomic session writes. */
import {collectionSearchKey,collectionMatchingTracks,collectionFacets} from './collection-pagination.mjs';
import {csvRows} from './csv.mjs';
export const MAX_PERSONAL_PLAYLISTS=30;
export const MAX_PLAYLIST_MEMBERS=500;
export const MAX_TOTAL_MEMBERS=5000;
const idPattern=/^pl-[a-zA-Z0-9-]{1,80}$/;
const songPattern=/^(commons|jamendo|audius|jellyfin|youtube|deezer):[\w-]{1,120}$/;
const cleanName=value=>typeof value==='string'?value.trim().replace(/\s+/g,' '):'';
export function validatePersonalPlaylists(value){
  if(!Array.isArray(value)||value.length>MAX_PERSONAL_PLAYLISTS)throw Error('Invalid personal playlists.');
  const ids=new Set(),names=new Set();let total=0;
  return value.map(p=>{
    const name=cleanName(p?.name),key=collectionSearchKey(name);
    if(!p||!idPattern.test(p.id)||typeof p.id!=='string'||ids.has(p.id)||!name||name.length>60||names.has(key)||
      !Array.isArray(p.trackIds)||p.trackIds.length>MAX_PLAYLIST_MEMBERS)
      throw Error('Invalid or duplicate personal playlist.');
    if(p.trackIds.some(id=>typeof id!=='string'||!songPattern.test(id))||new Set(p.trackIds).size!==p.trackIds.length)
      throw Error('Invalid or duplicate personal playlist song.');
    total+=p.trackIds.length;
    if(total>MAX_TOTAL_MEMBERS)throw Error('Personal playlist membership limit exceeded.');
    ids.add(p.id);names.add(key);
    return {id:p.id,name,trackIds:[...p.trackIds]};
  });
}
export function personalPlaylists(state){return state?.personalPlaylists??[];}
export function editPersonalPlaylist(state,{type,id,name,trackId,direction,trackIds,newId,order,catalog=[]}={}){
  const lists=validatePersonalPlaylists(personalPlaylists(state));
  if(type==='create'){
    if(lists.length>=MAX_PERSONAL_PLAYLISTS)throw Error('Playlist limit reached (30). Delete a playlist first.');
    lists.push({id,name:cleanName(name),trackIds:[]});
  }else{
    const p=lists.find(x=>x.id===id);
    if(!p)throw Error('Playlist not found.');
    switch(type){
      case 'duplicate':{
        if(lists.length>=MAX_PERSONAL_PLAYLISTS)throw Error('Playlist limit reached (30).');
        lists.push({id:newId,name:cleanName(name)||duplicatePlaylistName(p.name,lists),trackIds:[...p.trackIds]});break;
      }
      case 'add-many':{
        if(!Array.isArray(trackIds))throw Error('Invalid song selection.');
        const saved=new Set(state.favorites),existing=new Set(p.trackIds);
        const added=[...new Set(trackIds)].filter(id=>!existing.has(id));
        if(added.some(id=>!saved.has(id)))throw Error('All added songs must be currently saved.');
        if(!added.length)return state;
        if(p.trackIds.length+added.length>MAX_PLAYLIST_MEMBERS)throw Error('Adding these songs would exceed the 500-song playlist limit.');
        p.trackIds.push(...added);break;
      }
      case 'reorder':{
        if(!['title','artist','reverse'].includes(order))throw Error('Invalid playlist order.');
        if(order==='reverse')p.trackIds.reverse();
        else {
          const byId=new Map(catalog.filter(t=>t?.id).map(t=>[t.id,t]));
          const known=p.trackIds.filter(id=>byId.get(id)?.[order]),missing=p.trackIds.filter(id=>!byId.get(id)?.[order]);
          known.sort((a,b)=>collectionSearchKey(byId.get(a)[order]).localeCompare(collectionSearchKey(byId.get(b)[order])));
          p.trackIds=[...known,...missing];
        }
        if(p.trackIds.every((id,i)=>id===personalPlaylists(state).find(x=>x.id===p.id).trackIds[i]))return state;
        break;
      }
      case 'rename':p.name=cleanName(name);break;
      case 'delete':lists.splice(lists.indexOf(p),1);break;
      case 'add':
        if(!state.favorites.includes(trackId))throw Error('Save this song before adding it to a playlist.');
        if(p.trackIds.includes(trackId))return state;
        if(p.trackIds.length>=MAX_PLAYLIST_MEMBERS)throw Error('Playlist is full (500 songs).');
        p.trackIds.push(trackId);break;
      case 'remove':p.trackIds=p.trackIds.filter(x=>x!==trackId);break;
      case 'move':{
        const index=p.trackIds.indexOf(trackId),next=index+direction;
        if(![-1,1].includes(direction)||index<0||next<0||next>=p.trackIds.length)return state;
        [p.trackIds[index],p.trackIds[next]]=[p.trackIds[next],p.trackIds[index]];break;
      }
      default:throw Error('Unknown playlist action.');
    }
  }
  return {...state,personalPlaylists:validatePersonalPlaylists(lists)};
}
export function playlistAvailability(playlist,favorites=[],catalog=[]){
  const saved=new Set(favorites),byId=new Map(catalog.filter(t=>t?.id).map(t=>[t.id,t]));
  return (playlist?.trackIds||[]).map(id=>({id,saved:saved.has(id),track:byId.get(id)||null,available:saved.has(id)&&byId.has(id)}));
}

/** A generated copy name never collides with an existing normalized name. */
export function duplicatePlaylistName(name,lists=[]){
  const keys=new Set(lists.map(p=>collectionSearchKey(p.name)));
  for(let i=1;i<=MAX_PERSONAL_PLAYLISTS+1;i++){
    const suffix=i===1?' (copy)':' (copy '+i+')';
    const candidate=cleanName(name).slice(0,60-suffix.length).trimEnd()+suffix;
    if(!keys.has(collectionSearchKey(candidate)))return candidate;
  }
  throw Error('No unique playlist copy name available.');
}
export function playlistBulkPlan(state,playlist,catalog,options={}){
  const byId=new Map(catalog.filter(t=>t?.id).map(t=>[t.id,t]));
  const tracks=[...new Set(state.favorites||[])].map(id=>byId.get(id)).filter(Boolean);
  const facets=collectionFacets(tracks,state.history);
  const genre=facets.genres.find(f=>collectionSearchKey(f.value)===collectionSearchKey(options.genre))?.value||'all';
  const mood=facets.moods.find(f=>collectionSearchKey(f.value)===collectionSearchKey(options.mood))?.value||'all';
  const matching=collectionMatchingTracks(tracks,state.favorites,{...options,genre,mood,moodById:facets.moodById});
  const existing=new Set(playlist?.trackIds||[]);
  const ids=matching.map(t=>t.id).filter(id=>!existing.has(id));
  const total=personalPlaylists(state).reduce((n,p)=>n+p.trackIds.length,0);
  const remaining=Math.max(0,Math.min(MAX_PLAYLIST_MEMBERS-existing.size,MAX_TOTAL_MEMBERS-total));
  return {ids,matching:matching.length,remaining,canAdd:ids.length>0&&ids.length<=remaining};
}
export function personalPlaylistCsv(playlist,favorites,catalog){
  return csvRows([['Position','Track ID','Title','Artist','Genre','Mood','Status'],
    ...playlistAvailability(playlist,favorites,catalog).map((r,i)=>[i+1,r.id,r.track?.title,r.track?.artist,r.track?.genre,r.track?.mood,r.available?'Saved':r.saved?'Missing details':'Not currently saved'])]);
}
