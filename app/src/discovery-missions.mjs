/** Optional goals over retained ordinary discovery decisions. No tracking,
 * reward currency, timers, provider calls or independent unlock state. */
import {knownArtist,signalKey} from './discovery/adaptive-ranking.mjs';
import {journalDateKey} from './listening-journal.mjs';
export const MISSION_PERIODS=Object.freeze(['today','7']);
export const MISSION_IDS=Object.freeze(['five-choices','artist-explorer','genre-explorer','wild-card']);
const DAY=86400000;
export function discoveryMissions(history=[],catalog=[],{period='7',now=Date.now()}={}){
  const clock=Number.isSafeInteger(now)&&now>0&&now<=8640000000000000?now:Date.now();
  const days=period==='today'?1:7;
  const start=(Math.floor(clock/DAY)-days+1)*DAY;
  const latest=new Map();
  for(const e of history)if(typeof e?.id==='string'&&e.id.trim()&&['like','pass'].includes(e.action))latest.set(e.id,e);
  const lookup=new Map(catalog.filter(t=>t?.id).map(t=>[t.id,t]));
  const artists=new Set(),genres=new Set();
  let decisions=0,wild=0,unknownArtist=0,unknownGenre=0,undated=0,excludedContext=0;
  for(const e of latest.values()){
    if(!journalDateKey(e.at,clock)){undated++;continue;}
    if(e.at<start)continue;
    // Only explicit ordinary discovery is eligible; older unspecified
    // contexts, searches and shared challenges are not assumed eligible.
    if(e.context!=='discovery'){excludedContext++;continue;}
    decisions++;
    if(e.route==='explore')wild++;
    const t=lookup.get(e.id);
    const artist=knownArtist(e.artist)||knownArtist(t?.artist);
    const genre=signalKey(e.genre)||signalKey(t?.genre);
    if(artist)artists.add(artist);else unknownArtist++;
    if(genre)genres.add(genre);else unknownGenre++;
  }
  const card=(id,title,detail,value,goal)=>({id,title,detail,value,goal,progress:Math.min(value,goal),complete:value>=goal});
  return {period:days===1?'today':'7',from:new Date(start).toISOString().split('T')[0],to:journalDateKey(clock,clock),
    decisions,unknownArtist,unknownGenre,undated,excludedContext,
    cards:[
      card('five-choices','Five discoveries','Make five distinct Keep or Pass choices.',decisions,5),
      card('artist-explorer','Artist explorer','Rate songs by three identified artists.',artists.size,3),
      card('genre-explorer','Genre explorer','Rate songs from three identified genres.',genres.size,3),
      card('wild-card','Into the unknown','Make three distinct choices on the Wild Card path.',wild,3)
    ]};
}
