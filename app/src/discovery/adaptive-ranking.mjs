/** Calibrated local preference ranking. Inputs are actual Keep/Pass decisions,
 * not recognition, autoplay, search queries or fabricated audio properties. */
import {artistKey} from './rotation.mjs';
const unknown=new Set(['','unknown','unknown artist','various artists','all','fresh']);
export const knownArtist=value=>{const key=artistKey(value);return unknown.has(key)?'':key;};
export const signalKey=value=>{
  const key=typeof value==='string'?value.trim().normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase():'';
  return unknown.has(key)?'':key;
};
const valid=e=>e?.id&&['like','pass'].includes(e.action);
function accumulate(map,key,liked,weight){
  if(!key)return;
  const row=map.get(key)||{keeps:0,passes:0,likeWeight:0,passWeight:0};
  row[liked?'keeps':'passes']++;
  row[liked?'likeWeight':'passWeight']+=weight;
  map.set(key,row);
}
export function buildPreferenceProfile(history=[],catalog=[]){
  const byId=new Map(catalog.filter(t=>t?.id).map(t=>[t.id,t]));
  const unique=new Map();
  for(const e of history)if(valid(e))unique.set(e.id,e);
  const events=[...unique.values()];
  const artists=new Map(),genres=new Map(),moods=new Map();
  for(let i=0;i<events.length;i++){
    const e=events[i],track=byId.get(e.id);
    // Keep a floor for older preferences; the most recent ~100 decisions
    // carry more weight. Index-based decay is stable without a wall clock.
    const recency=.35+.65*Math.pow(.5,(events.length-1-i)/100);
    const context=e.context==='search'?.5:e.context==='challenge'?.35:1;
    const weight=recency*context,liked=e.action==='like';
    accumulate(artists,knownArtist(e.artist)||knownArtist(track?.artist),liked,weight);
    accumulate(genres,signalKey(e.genre)||signalKey(track?.genre),liked,weight);
    accumulate(moods,signalKey(e.mood)||signalKey(track?.mood),liked,weight);
  }
  return {artists,genres,moods,events};
}
/** Neutral prior prevents one vote from overpowering a catalog. Negative
 * evidence is symmetric; unknown metadata contributes no novelty bonus. */
export function affinity(row){
  if(!row)return 0;
  return (row.likeWeight-row.passWeight)/(row.likeWeight+row.passWeight+2);
}
export function createCandidateScorer(profile,{mode='balanced',recentArtists=[],artistAppearances={},searching=false}={}){
  const weights=mode==='familiar'?[4,3,1.5,.3]:mode==='explore'?[.5,1,.75,2.2]:[2.5,2.5,1.25,1.1];
  const [a,g,m,n]=weights;
  const recent=profile.events.slice(-6),recentGenres=recent.slice(-4).map(e=>signalKey(e.genre));
  const lastArtists=new Set([...recent.map(e=>knownArtist(e.artist)),...recentArtists.slice(-4).map(knownArtist)].filter(Boolean));
  const streakGenre=recentGenres.length===4&&recentGenres[0]&&recentGenres.every(key=>key===recentGenres[0])?recentGenres[0]:null;
  return track=>{
    const artist=knownArtist(track.artist),genre=signalKey(track.genre),mood=signalKey(track.mood);
    const artistRow=profile.artists.get(artist),genreRow=profile.genres.get(genre),moodRow=profile.moods.get(mood);
    const popularity=Number.isFinite(track.rank)&&track.rank>0?Math.max(0,Math.min(.75,(Math.log10(track.rank)-3)*.25)):0;
    if(searching)return popularity;
    const novelty=genre&&!genreRow?n:0;
    const streak=genre&&genre===streakGenre?2:0;
    const repetition=artist&&lastArtists.has(artist)?2:0;
    const exposure=artist?Math.min(2,Math.max(0,Number(artistAppearances[artist])||0)*.25):0;
    return a*affinity(artistRow)+g*affinity(genreRow)+m*affinity(moodRow)+novelty+popularity-streak-repetition-exposure;
  };
}
export function scoreCandidate(track,profile,options={}){
  return createCandidateScorer(profile,options)(track);
}
/** One representative per artist before sampling. A catalog page with 100
 * recordings by one performer cannot buy 100 chances in the top cohort. */
export function rankedArtistCohort(candidates,profile,options={},random=Math.random){
  const ranked=new Map(),scoreTrack=createCandidateScorer(profile,options);
  const draw=()=>Math.max(0,Math.min(1,Number(random())||0));
  for(const track of candidates){
    const key=knownArtist(track.artist)||'track:'+track.id;
    const score=scoreTrack(track),previous=ranked.get(key);
    if(!previous||score>previous.score)ranked.set(key,{track,score,ties:1});
    else if(score===previous.score){
      previous.ties++;
      // Reservoir sampling chooses one equally scored recording without
      // giving that artist an additional chance in the cross-artist draw.
      const sample=draw();
      if(sample>1-1/previous.ties)previous.track=track;
    }
  }
  const sorted=[...ranked.values()].map(row=>({track:row.track,score:row.score+draw()*.35})).sort((a,b)=>b.score-a.score);
  if(!sorted.length)return [];
  // Stay near the strongest evidence, but retain up to four distinct voices.
  return sorted.filter(x=>x.score>=sorted[0].score-1.5).slice(0,4);
}
