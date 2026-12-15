/** Discovery Atlas: an evidence map, not an artist-similarity engine.
 * Read-only, deterministic and bounded. Each retained track contributes
 * at most one observation; known history metadata wins over catalog fallback.
 */
import {knownArtist,signalKey} from './discovery/adaptive-ranking.mjs';
import {journalDateKey} from './listening-journal.mjs';
import {achievementCabinet} from './achievements.mjs';
export const ATLAS_PERIODS=Object.freeze(['all','7','30']);
export const ATLAS_HISTORY_PERIODS=Object.freeze(['7','30']);
export const ATLAS_DIRECTIONS=Object.freeze(['all','like','pass']);
export const ATLAS_PAIR_LIMIT=16;
export const ATLAS_SAMPLE_LIMIT=3;
export const ATLAS_GRAPH_LIMIT=8;
export const ATLAS_BRIDGE_GENRE_LIMIT=6;
export const ATLAS_BRIDGE_ARTIST_LIMIT=6;
const clean=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
function retainedAtlasEvidence(history,catalog){
  const latest=new Map(),byId=new Map();
  for(const t of catalog)if(t?.id&&!byId.has(t.id))byId.set(t.id,t);
  for(const e of history)if(typeof e?.id==='string'&&e.id.trim()&&['like','pass'].includes(e.action)){
    // Move repeated identities to their most recent observed position.
    latest.delete(e.id);latest.set(e.id,e);
  }
  return {latest,byId};
}
function atlasLabels(e,byId){
    const track=byId.get(e.id);
    const artist=clean(e.artist,180),genre=clean(e.genre,30);
    const artistLabel=knownArtist(artist)?artist:clean(track?.artist,180);
    const genreLabel=signalKey(genre)?genre:clean(track?.genre,30);
    const a=knownArtist(artistLabel),g=signalKey(genreLabel);
  return {track,artist,genre,artistLabel,genreLabel,a,g};
}
export function discoveryAtlas(history=[],catalog=[],{period='all',direction='all',now=Date.now()}={}){
  const selectedPeriod=ATLAS_PERIODS.includes(period)?period:'all';
  const selectedDirection=ATLAS_DIRECTIONS.includes(direction)?direction:'all';
  const clock=journalDateKey(now,now)?now:Date.now();
  const cutoff=selectedPeriod==='all'?null:(Math.floor(clock/86400000)-Number(selectedPeriod)+1)*86400000;
  const {latest,byId}=retainedAtlasEvidence(history,catalog);
  const artists=new Set(),genres=new Set(),pairs=new Map();
  let withArtist=0,withGenre=0,withBoth=0,decisions=0,undated=0,outside=0,otherDirection=0;
  for(const e of latest.values()){
    const dated=Boolean(journalDateKey(e.at,clock));
    if(!dated)undated++;
    if(cutoff!==null&&(!dated||e.at<cutoff)){outside++;continue;}
    if(selectedDirection!=='all'&&e.action!==selectedDirection){otherDirection++;continue;}
    decisions++;
    const {track,artist,genre,artistLabel,genreLabel,a,g}=atlasLabels(e,byId);
    if(a){artists.add(a);withArtist++;}
    if(g){genres.add(g);withGenre++;}
    if(!a||!g)continue;
    withBoth++;
    const key=JSON.stringify([a,g]);
    const row=pairs.get(key)||{key,artistKey:a,genreKey:g,artist:artistLabel,genre:genreLabel,keeps:0,passes:0,total:0,historyLabels:0,catalogLabels:0,samples:[]};
    row[knownArtist(artist)&&signalKey(genre)?'historyLabels':'catalogLabels']++;
    row[e.action==='like'?'keeps':'passes']++;row.total++;
    row.samples.unshift({title:clean(e.title,180)||clean(track?.title,180)||null,action:e.action});
    if(row.samples.length>ATLAS_SAMPLE_LIMIT)row.samples.pop();
    pairs.set(key,row);
  }
  const ranked=[...pairs.values()].sort((a,b)=>b.total-a.total||a.artist.localeCompare(b.artist)||a.genre.localeCompare(b.genre));
  return {period:selectedPeriod,direction:selectedDirection,
    totalRetained:latest.size,decisions,undated,outside,otherDirection,
    from:cutoff===null?null:new Date(cutoff).toISOString().slice(0,10),
    to:cutoff===null?null:journalDateKey(clock,clock),
    withArtist,withGenre,withBoth,artists:artists.size,genres:genres.size,
    totalPairs:ranked.length,rows:ranked.slice(0,ATLAS_PAIR_LIMIT),bridges:buildGenreBridges(ranked)};
}

/** A bounded bipartite network over observed artist/genre pairs. Separate
 * namespaces keep identically named artists and genres distinct. Positions
 * follow ranked evidence order, never imply similarity or distance. */
export function atlasEvidenceGraph(model,selectedKey=''){
  const rows=(model?.rows||[]).slice(0,ATLAS_GRAPH_LIMIT);
  const artists=new Map(),genres=new Map();
  for(const row of rows){
    if(!artists.has(row.artistKey))artists.set(row.artistKey,{key:row.artistKey,label:row.artist});
    if(!genres.has(row.genreKey))genres.set(row.genreKey,{key:row.genreKey,label:row.genre});
  }
  const height=Math.max(144,36+Math.max(artists.size,genres.size)*38);
  const layout=map=>[...map.values()].map((node,index,all)=>({...node,y:all.length===1?height/2:32+index*(height-64)/(all.length-1)}));
  const left=layout(artists),right=layout(genres);
  const ly=new Map(left.map(n=>[n.key,n.y])),ry=new Map(right.map(n=>[n.key,n.y]));
  const selected=rows.find(row=>row.key===selectedKey)||null;
  const largest=Math.max(1,...rows.map(row=>row.total));
  const edges=rows.map((row,index)=>({...row,index:index+1,y1:ly.get(row.artistKey),y2:ry.get(row.genreKey),
    width:2+4*row.total/largest,selected:row.key===selected?.key}));
  return {height,left,right,edges,selected,omitted:Math.max(0,(model?.totalPairs||0)-rows.length),
    represented:rows.reduce((sum,row)=>sum+row.total,0)};
}

/** Derive bridges from the complete filtered pair set, not the graph's
 * display slice. A bridge is shared observed genre metadata, not similarity. */
function buildGenreBridges(ranked){
  const groups=new Map();
  for(const row of ranked){
    const group=groups.get(row.genreKey)||{key:row.genreKey,genre:row.genre,artists:[],total:0,keeps:0,passes:0};
    group.artists.push(row);group.total+=row.total;group.keeps+=row.keeps;group.passes+=row.passes;
    groups.set(row.genreKey,group);
  }
  const eligible=[...groups.values()].filter(group=>group.artists.length>=2)
    .sort((a,b)=>b.artists.length-a.artists.length||b.total-a.total||a.genre.localeCompare(b.genre));
  return {totalGenres:eligible.length,groups:eligible.slice(0,ATLAS_BRIDGE_GENRE_LIMIT).map(group=>({
    ...group,artistCount:group.artists.length,artists:group.artists.slice(0,ATLAS_BRIDGE_ARTIST_LIMIT)
  }))};
}

/** Validate against the current displayed bridge, not arbitrary DOM text.
 * Never truncate a name into a different query or submit it automatically. */
export function atlasBridgeSearchDraft(model,genreKey,artistKey){
  if(typeof genreKey!=='string'||typeof artistKey!=='string')return '';
  const row=model?.bridges?.groups.find(group=>group.key===genreKey)?.artists.find(item=>item.artistKey===artistKey);
  const value=row?.artist;
  return typeof value==='string'&&knownArtist(value)&&value.length<=90&&
    !/[\u0000-\u001f\u007f]/.test(value)?value:'';
}

/** Compare a selected observed pair over adjacent nonoverlapping UTC windows.
 * Like the Atlas, count the latest retained choice per identity, NOT historical
 * events overwritten by later choices. Independent of the browsing lenses. */
export function atlasConnectionHistory(history=[],catalog=[],key='',{period='7',now=Date.now()}={}){
  if(typeof key!=='string'||!key)return null;
  const days=ATLAS_HISTORY_PERIODS.includes(period)?Number(period):7;
  const clock=journalDateKey(now,now)?now:Date.now(),day=86400000;
  const today=Math.floor(clock/day)*day,start=today-(days-1)*day,prior=start-days*day;
  const date=at=>new Date(at).toISOString().split('T')[0];
  const window=(from,to)=>({from:date(from),to:date(to),allChoices:0,identifiedChoices:0,keeps:0,passes:0,total:0,historyLabels:0,catalogLabels:0});
  const current=window(start,today),previous=window(prior,start-day);
  let undated=0,pairUndated=0,pairOutside=0,observed=false;
  const {latest,byId}=retainedAtlasEvidence(history,catalog);
  for(const e of latest.values()){
    const {artist,genre,a,g}=atlasLabels(e,byId);
    const matches=Boolean(a&&g&&JSON.stringify([a,g])===key);
    if(matches)observed=true;
    if(!journalDateKey(e.at,clock)){undated++;if(matches)pairUndated++;continue;}
    if(e.at<prior){if(matches)pairOutside++;continue;}
    const w=e.at>=start?current:previous;
    w.allChoices++;
    if(a&&g)w.identifiedChoices++;
    if(!matches)continue;
    w.total++;w[e.action==='like'?'keeps':'passes']++;
    w[knownArtist(artist)&&signalKey(genre)?'historyLabels':'catalogLabels']++;
  }
  if(!observed)return null;
  for(const w of [current,previous])w.keepRate=w.total?Math.round(100*w.keeps/w.total):null;
  return {days,current,previous,undated,pairUndated,pairOutside,
    change:{total:current.total-previous.total,keeps:current.keeps-previous.keeps,passes:current.passes-previous.passes}};
}

/** Privacy-minimal snapshot for the personal retrospective. Optional labels
 * and lifetime milestones are opt-in; nothing includes raw events or IDs. */
export function atlasRetrospective({state={},catalog=[],quizStats={},tournaments=[],period='all',includeLabels=false,includeMilestones=false,now=Date.now()}={}){
  const selected=ATLAS_PERIODS.includes(period)?period:'all';
  const clock=journalDateKey(now,now)?now:Date.now();
  const cutoff=selected==='all'?null:(Math.floor(clock/86400000)-Number(selected)+1)*86400000;
  const {latest,byId}=retainedAtlasEvidence(state.history||[],catalog);
  const artists=new Map(),genres=new Map(),keptArtists=new Set(),keptGenres=new Set(),days=new Set(),pairs=new Set();
  let total=0,keeps=0,passes=0,withArtist=0,withGenre=0,withBoth=0,historyLabels=0,catalogLabels=0,undated=0,excluded=0;
  const tally=(map,key,label,action)=>{
    const row=map.get(key)||{label,keeps:0,passes:0,total:0};
    row.total++;row[action==='like'?'keeps':'passes']++;map.set(key,row);
  };
  for(const e of latest.values()){
    const date=journalDateKey(e.at,clock);
    if(!date)undated++;
    if(cutoff!==null&&(!date||e.at<cutoff)){excluded++;continue;}
    if(date)days.add(date);
    total++;if(e.action==='like')keeps++;else passes++;
    const {artist,genre,artistLabel,genreLabel,a,g}=atlasLabels(e,byId);
    if(a){withArtist++;tally(artists,a,artistLabel,e.action);if(e.action==='like')keptArtists.add(a);}
    if(g){withGenre++;tally(genres,g,genreLabel,e.action);if(e.action==='like')keptGenres.add(g);}
    if(a&&g){withBoth++;pairs.add(JSON.stringify([a,g]));if(knownArtist(artist)&&signalKey(genre))historyLabels++;else catalogLabels++;}
  }
  const report={format:'aftertone-retrospective',version:1,scope:{
    period:selected,from:cutoff===null?null:new Date(cutoff).toISOString().split('T')[0],
    to:cutoff===null?null:journalDateKey(clock,clock),basis:'Latest retained Keep or Pass per song; UTC calendar days; today incomplete',
    retainedChoices:latest.size,excludedChoices:excluded,undatedOrFutureChoices:undated
  },choices:{total,keeps,passes,keepRate:total?Math.round(100*keeps/total):null,datedDecisionDays:days.size},
  coverage:{withArtist,withGenre,withBoth,historyLabels,catalogLabels},
  discovery:{artists:artists.size,genres:genres.size,connections:pairs.size,keptArtists:keptArtists.size,keptGenres:keptGenres.size}};
  // Rank by Keeps, then recorded choices; do not claim a preference when no
  // Keep exists. Labels are deliberately excluded from the default projection.
  const top=map=>[...map.values()].filter(row=>row.keeps>0).sort((a,b)=>b.keeps-a.keeps||b.total-a.total||a.label.localeCompare(b.label)).slice(0,5);
  if(includeLabels===true)report.highlights={artists:top(artists),genres:top(genres)};
  if(includeMilestones===true){
    const cabinet=achievementCabinet({state,catalog,quizStats,tournaments,now:clock});
    report.lifetimeMilestones={earned:cabinet.earned,total:cabinet.total,
      groups:cabinet.groups.map(group=>({label:group.label,earned:group.earned,total:group.total}))};
  }
  return report;
}
