/** Local daily discovery plan. No provider requests, media playback, storage or clock.
 * UTC date is supplied by the caller; same input yields same plan. Lanes describe
 * retained metadata evidence, not artist similarity or availability guarantees.
 * One song per known normalized artist; no previously rated or saved IDs.
 * Sparse pools return a shortfall rather than invented songs or repeated artists.
 */
import {knownArtist,signalKey} from './adaptive-ranking.mjs';

function validMixDay(day){
  if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
  const at=Date.parse(day+'T00:00:00Z');
  return Number.isFinite(at)&&new Date(at).toISOString().slice(0,10)===day;
}
function mixHash(text){
  let hash=2166136261;
  for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619);
  return hash>>>0;
}
function compareText(a,b){return a<b?-1:a>b?1:0;}
export function planDailyMix({day,catalog=[],history=[],favoriteIds=[],limit=12,candidateIds=null}={}){
  if(!validMixDay(day))throw new RangeError('Daily mix requires a valid UTC calendar date');
  if(!Array.isArray(catalog)||!Array.isArray(history)||!Array.isArray(favoriteIds))throw new TypeError('Daily mix inputs must be arrays');
  if(candidateIds!==null && !(candidateIds instanceof Set))throw new TypeError('Expected a candidate ID set');
  const size=Number.isSafeInteger(limit)?Math.max(1,Math.min(24,limit)):12;
  const validId=id=>typeof id==='string'&&id.trim()!=='';
  const byId=new Map(),latest=new Map(),artists=new Map(),genres=new Map();
  for(const track of catalog)if(validId(track?.id)&&!byId.has(track.id))byId.set(track.id,track);
  for(const e of history)if(validId(e?.id)&&['like','pass'].includes(e.action))latest.set(e.id,e);
  const label=(value,key)=>typeof value==='string'?key(value):'';
  const add=(map,key,action)=>{
    if(!key)return;
    const row=map.get(key)||{keeps:0,passes:0};row[action==='like'?'keeps':'passes']++;map.set(key,row);
  };
  for(const e of latest.values()){
    const track=byId.get(e.id);
    add(artists,label(e.artist,knownArtist)||label(track?.artist,knownArtist),e.action);
    add(genres,label(e.genre,signalKey)||label(track?.genre,signalKey),e.action);
  }
  const saved=new Set(favoriteIds.filter(validId)),pools={familiar:[],adjacent:[],fresh:[],other:[]};
  const positive=row=>!!row&&row.keeps>row.passes;
  const negative=row=>!!row&&row.passes>row.keeps;
  const count=row=>row?{keeps:row.keeps,passes:row.passes}:{keeps:0,passes:0};
  let eligible=0,excluded=0,unidentified=0,negativeArtist=0;
  for(const track of byId.values()){
    // Retain the entire catalog for historical label recovery, but only draw
    // from the caller's eligible discovery pool.
    if(candidateIds && !candidateIds.has(track.id))continue;
    if(latest.has(track.id)||saved.has(track.id)){excluded++;continue;}
    const artist=label(track.artist,knownArtist),genre=label(track.genre,signalKey);
    if(!artist){unidentified++;continue;}
    const a=artists.get(artist),g=genres.get(genre);
    if(negative(a)){negativeArtist++;continue;}
    const lane=positive(a)?'familiar':positive(g)?'adjacent':genre&&!g&&!a?'fresh':'other';
    const evidence=lane==='familiar'?count(a):lane==='adjacent'?count(g):null;
    const score=evidence?(evidence.keeps-evidence.passes)/(evidence.keeps+evidence.passes+2):0;
    pools[lane].push({id:track.id,artist,genre,lane,evidence,score,order:mixHash(JSON.stringify([day,track.id]))});
    eligible++;
  }
  for(const pool of Object.values(pools))pool.sort((a,b)=>b.score-a.score||a.order-b.order||compareText(a.id,b.id));
  const pattern=['adjacent','fresh','familiar','fresh','adjacent','other'];
  const used=new Set(),genreCounts=new Map(),entries=[];
  while(entries.length<size){
    const desired=pattern[entries.length%pattern.length];
    let chosen=null;
    for(const lane of [desired,...['adjacent','fresh','familiar','other'].filter(x=>x!==desired)]){
      // Prefer a less represented genre among the strongest evidence tier.
      for(const row of pools[lane]){
        if(used.has(row.artist))continue;
        if(!chosen||row.score>chosen.score||
          (row.score===chosen.score&&(genreCounts.get(row.genre)||0)<(genreCounts.get(chosen.genre)||0)))chosen=row;
      }
      if(chosen)break;
    }
    if(!chosen)break;
    used.add(chosen.artist);genreCounts.set(chosen.genre,(genreCounts.get(chosen.genre)||0)+1);
    entries.push({id:chosen.id,lane:chosen.lane,evidence:chosen.evidence});
  }
  return {day,requested:size,entries,coverage:{retainedChoices:latest.size,eligible,excluded,unidentified,negativeArtist},
    shortfall:size-entries.length};
}

/** An explicit preview uses the current route's already loaded audio candidates.
 * Hold the regular card aside so leaving can resume it without a silent skip. */
export function dailyMixPreview({day,tracks,catalog,history,favorites,currentId}){
  const candidateIds=new Set(tracks.filter(track=>track?.id && track.id!==currentId &&
    track.source!=='youtube' && !String(track.id).startsWith('youtube:')).map(track=>track.id));
  return planDailyMix({day,catalog,history,favoriteIds:favorites,candidateIds});
}

export function dailyMixReason({lane,evidence}){
  if(lane==='fresh')return 'New artist and genre in your choices';
  if(lane==='other')return 'Wildcard · no clear preference yet';
  const subject=lane==='adjacent'?'Genre':'Artist';
  const {keeps,passes}=evidence;
  return subject+' · '+keeps+' Keep'+(keeps===1?'':'s')+' / '+passes+' Pass'+(passes===1?'':'es');
}

// A background refresh or UTC midnight may change the reviewed lineup.
// Never substitute a new order or new explanation behind the Play button.
export function sameDailyLineup(reviewed,next){
  return reviewed.day===next.day && reviewed.entries.length===next.entries.length &&
    reviewed.entries.every(({id,lane,evidence},i)=>{
      const entry=next.entries[i];
      return id===entry.id && lane===entry.lane && evidence?.keeps===entry.evidence?.keeps &&
        evidence?.passes===entry.evidence?.passes;
    });
}

/** Previous only revisits skipped picks. A vote may be reversed separately
 * via Undo. Moving forward after Previous must not lose the interrupted pick. */
export function dailyMixStep({plan,index},direction,{history,favorites,failed,skipped,lookup}){
  if(![1,-1].includes(direction))return null;
  const blocked=new Set([...history.map(event=>event.id),...favorites]);
  for(let i=index+direction;i>=0 && i<plan.entries.length;i+=direction){
    const entry=plan.entries[i],id=entry.id;
    if(blocked.has(id)||failed.has(id)||(direction<0&&!skipped.has(id)))continue;
    const track=lookup(id);
    if(track && track.source!=='youtube'&&!id.startsWith('youtube:')){
      return {index:i,track:{...track,seedReason:dailyMixReason(entry)}};
    }
  }
  return null;
}
