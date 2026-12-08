/** Read-only stretches of consecutive retained choices, not inferred
 * recommendation edges, sessions, or elapsed listening time. */
import {JOURNAL_PATH_LABELS,journalEventPath} from './listening-journal.mjs';
export const TRAIL_LIMIT=8;
export const TRAIL_ENTRY_LIMIT=5;
const clean=value=>typeof value==='string'?value.trim():'';
const validAt=(at,now)=>Number.isSafeInteger(at)&&at>0&&at<=8640000000000000&&at<=now;

export function discoveryTrails(history=[],catalog=[],{now=Date.now()}={}){
  const clock=Number.isSafeInteger(now)&&now>0&&now<=8640000000000000?now:Date.now();
  const byId=new Map(catalog.filter(t=>t?.id).map(t=>[t.id,t]));
  const recent=[];
  let active=null,trailCount=0,decisions=0,undated=0;
  for(const event of history){
    if(!event?.id||!['like','pass'].includes(event.action))continue;
    decisions++;
    const path=journalEventPath(event);
    const date=validAt(event.at,clock)?new Date(event.at).toISOString().slice(0,10):null;
    if(!date)undated++;
    // A missing date cannot establish continuity. Do not merge it into
    // a dated stretch or into another unknown-date choice.
    if(!active||!date||active.date!==date||active.path!==path){
      active={path,label:JOURNAL_PATH_LABELS[path],date,total:0,kept:0,passed:0,entries:[]};
      trailCount++;
      recent.push(active);
      if(recent.length>TRAIL_LIMIT)recent.shift();
    }
    active.total++;
    active[event.action==='like'?'kept':'passed']++;
    const track=byId.get(event.id);
    active.entries.push({action:event.action,title:clean(event.title)||clean(track?.title)||null,
      artist:clean(event.artist)||clean(track?.artist)||null});
    if(active.entries.length>TRAIL_ENTRY_LIMIT)active.entries.shift();
  }
  return {decisions,undated,trailCount,trails:recent.reverse().map(trail=>({...trail,
    omitted:trail.total-trail.entries.length}))};
}
