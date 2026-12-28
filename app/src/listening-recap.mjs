/** Local-only, read-only listening recap. UTC calendar days are explicit so
 * daylight-saving changes and cross-device time zones cannot move buckets.
 * Only actual Keep/Pass decisions count; no estimated listening minutes. */
import {collectionSearchKey} from './collection-pagination.mjs';
export const RECAP_PERIODS=Object.freeze(['7','30','all']);
const DAY=86400000;
const validTime=at=>Number.isSafeInteger(at)&&at>0&&at<=8640000000000000;
const label=value=>typeof value==='string'?value.trim():'';
const known=value=>{const text=label(value);return text&&!['unknown','unknown artist','various artists','all','fresh'].includes(collectionSearchKey(text))?text:'';};
const emptyCounts=()=>({kept:0,passed:0,total:0});
function add(count,action){count.total++;count[action==='like'?'kept':'passed']++;}
function group(map,value,action){
  if(!value)return;
  const key=collectionSearchKey(value);
  if(!map.has(key))map.set(key,{label:value,...emptyCounts()});
  add(map.get(key),action);
}
const rank=map=>[...map.values()].sort((a,b)=>b.kept-a.kept||b.total-a.total||a.label.localeCompare(b.label)).slice(0,6);
export function listeningRecap(history=[],catalog=[],{period='all',now=Date.now()}={}){
  const selected=RECAP_PERIODS.includes(period)?period:'all';
  const clock=validTime(now)?now:Date.now();
  const today=Math.floor(clock/DAY)*DAY;
  const days=selected==='all'?14:Number(selected);
  const chartStart=today-(days-1)*DAY;
  const cutoff=selected==='all'?null:chartStart;
  const byId=new Map(catalog.filter(t=>t?.id).map(t=>[t.id,t]));
  const activity=Array.from({length:days},(_,i)=>({date:new Date(chartStart+i*DAY).toISOString().slice(0,10),...emptyCounts()}));
  const artists=new Map(),genres=new Map(),artistKeys=new Set();
  const total=emptyCounts();
  let undated=0,dated=0,unknownArtist=0;
  for(const e of history){
    if(!e?.id||!['like','pass'].includes(e.action))continue;
    const at=validTime(e.at)&&e.at<=clock?e.at:null;
    if(at===null)undated++;
    if(cutoff!==null&&(at===null||at<cutoff))continue;
    add(total,e.action);
    const track=byId.get(e.id);
    const artist=known(e.artist)||known(track?.artist);
    const genre=known(e.genre)||known(track?.genre);
    if(artist){artistKeys.add(collectionSearchKey(artist));group(artists,artist,e.action);}else unknownArtist++;
    group(genres,genre,e.action);
    if(at!==null){
      dated++;
      const bucket=Math.floor((at-chartStart)/DAY);
      if(bucket>=0&&bucket<days)add(activity[bucket],e.action);
    }
  }
  return {period:selected,...total,keepRate:total.total?Math.round(100*total.kept/total.total):null,
    artists:artistKeys.size,unknownArtist,undated,dated,activity,activeDays:activity.filter(d=>d.total).length,
    chartDays:days,topArtists:rank(artists),topGenres:rank(genres)};
}


/** Compare adjacent, non-overlapping UTC calendar windows. The current day
 * is partial; no future/undated decisions are assigned to either period. */
export function tasteEvolution(history=[],catalog=[],{period='30',now=Date.now()}={}){
  const days=period==='7'?7:30;
  const clock=validTime(now)?now:Date.now();
  const today=Math.floor(clock/DAY)*DAY;
  const start=today-(days-1)*DAY,previousStart=start-days*DAY;
  const makeWindow=(from,to)=>({from:new Date(from).toISOString().slice(0,10),
    to:new Date(to).toISOString().slice(0,10),...emptyCounts(),artists:0,unknownArtist:0,keepRate:null});
  const current=makeWindow(start,today),previous=makeWindow(previousStart,start-DAY);
  const byId=new Map(catalog.filter(t=>t?.id).map(t=>[t.id,t]));
  const currentArtists=new Map(),previousArtists=new Map();
  const currentGenres=new Map(),previousGenres=new Map();
  let undated=0;
  for(const e of history){
    if(!e?.id||!['like','pass'].includes(e.action))continue;
    if(!validTime(e.at)||e.at>clock){undated++;continue;}
    if(e.at<previousStart)continue;
    const recent=e.at>=start;
    const window=recent?current:previous,artists=recent?currentArtists:previousArtists;
    add(window,e.action);
    const track=byId.get(e.id);
    const artist=known(e.artist)||known(track?.artist);
    if(artist)group(artists,artist,e.action);else window.unknownArtist++;
    const genre=known(e.genre)||known(track?.genre);
    if(genre)group(recent?currentGenres:previousGenres,genre,e.action);
  }
  for(const [window,artists] of [[current,currentArtists],[previous,previousArtists]]){
    window.artists=artists.size;
    if(window.total)window.keepRate=Math.round(100*window.kept/window.total);
  }
  const comparable=current.total>0&&previous.total>0;
  // Only compare observed artist names, not assumed lifetime discoveries.
  const overlap=[...currentArtists.keys()].filter(key=>previousArtists.has(key)).length;
  const artistComparable=currentArtists.size>0&&previousArtists.size>0;
  const genres=[...new Set([...currentGenres.keys(),...previousGenres.keys()])].map(key=>{
    const recent=currentGenres.get(key),earlier=previousGenres.get(key);
    return {label:recent?.label??earlier.label,current:recent?.total??0,previous:earlier?.total??0,
      currentKept:recent?.kept??0,previousKept:earlier?.kept??0};
  }).sort((a,b)=>(b.current+b.previous)-(a.current+a.previous)||a.label.localeCompare(b.label));
  const coverage=map=>[...map.values()].reduce((sum,row)=>sum+row.total,0);
  return {days,current,previous,undated,comparable,
    lowSample:comparable&&(current.total<5||previous.total<5),
    keepRateDelta:comparable?current.keepRate-previous.keepRate:null,
    artistOverlap:artistComparable?{shared:overlap,currentOnly:currentArtists.size-overlap,previousOnly:previousArtists.size-overlap}:null,
    genreCoverage:{current:coverage(currentGenres),previous:coverage(previousGenres)},
    genreCount:genres.length,genres:genres.slice(0,6)};
}
