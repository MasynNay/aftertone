import {editPersonalPlaylist,personalPlaylists} from '../personal-playlists.mjs';
import {collectionSearchKey} from '../collection-pagination.mjs';

// Only the most recent run, in memory. Showing a pick is not proof it played.
export function startMixRecap(plan){
  return {day:plan.day,picks:plan.entries.map(({id})=>({id,status:'pending'}))};
}

export function markMixPick(run,index,outcome){
  const pick=run.picks[index];
  if(!pick)return;
  if(['unrated','skipped','unavailable'].includes(outcome)){
    run.picks[index]={id:pick.id,status:outcome};
  }else if(outcome?.id===pick.id && ['like','pass'].includes(outcome.action) && Number.isSafeInteger(outcome.at)){
    run.picks[index]={id:pick.id,status:outcome.action==='like'?'kept':'passed',at:outcome.at};
  }
}

// Do not count a later ordinary Discovery vote for the same ID after Undo.
export function mixResults(run,{history,favorites}){
  const retained=new Map(history.map(e=>[e.id,e]));
  const saved=new Set(favorites);
  const counts={kept:0,passed:0,skipped:0,unavailable:0,unrated:0,pending:0};
  const picks=run.picks.map(({id,status,at},index)=>{
    if(status==='kept'||status==='passed'){
      const vote=retained.get(id);
      if(vote?.at!==at || vote.action!==(status==='kept'?'like':'pass'))status='unrated';
    }
    counts[status]++;
    return {index,id,status,selectable:status==='kept'&&saved.has(id)};
  });
  return {counts,picks};
}

export function mixPlaylistName(day,state){
  const names=new Set(personalPlaylists(state).map(p=>collectionSearchKey(p.name)));
  const base='Daily Mix · '+day;
  let name=base;
  for(let n=2;names.has(collectionSearchKey(name));n++)name=base+' ('+n+')';
  return name;
}

// Build both edits in memory. The controller commits the final state once.
// Revalidate every position against the original run and current saved choices.
export function prepareMixPlaylist(state,run,{positions,destination,name,newId}){
  const {picks}=mixResults(run,state);
  if(!positions.size)throw Error('Select at least one Keep.');
  const ids=picks.filter(p=>p.selectable&&positions.has(p.index)).map(p=>p.id);
  if(ids.length!==positions.size)throw Error('Your Keeps changed. Review your selection.');
  const id=destination||newId;
  let next=state;
  if(!destination){
    if(!name?.trim())throw Error('Enter a playlist name.');
    if(personalPlaylists(state).some(p=>collectionSearchKey(p.name)===collectionSearchKey(name)))
      throw Error('That name is taken. Choose another name or add to the existing playlist.');
    next=editPersonalPlaylist(state,{type:'create',id,name});
  }
  const before=personalPlaylists(next).find(p=>p.id===id);
  next=editPersonalPlaylist(next,{type:'add-many',id,trackIds:ids});
  if(next===state)throw Error('All selected songs are already in that playlist.');
  const playlist=next.personalPlaylists.find(p=>p.id===id);
  return {next,id,added:playlist.trackIds.length-before.trackIds.length};
}
