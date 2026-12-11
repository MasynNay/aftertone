/** Discovery Atlas: an evidence map, not an artist-similarity engine.
 * Read-only, deterministic and bounded. Each retained track contributes
 * at most one observation; known history metadata wins over catalog fallback.
 */
import {knownArtist,signalKey} from './discovery/adaptive-ranking.mjs';
export const ATLAS_PAIR_LIMIT=16;
export const ATLAS_SAMPLE_LIMIT=3;
const clean=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
export function discoveryAtlas(history=[],catalog=[]){
  const latest=new Map(),byId=new Map();
  for(const t of catalog)if(t?.id&&!byId.has(t.id))byId.set(t.id,t);
  for(const e of history)if(typeof e?.id==='string'&&e.id.trim()&&['like','pass'].includes(e.action)){
    // Move repeated identities to their most recent observed position.
    latest.delete(e.id);latest.set(e.id,e);
  }
  const artists=new Set(),genres=new Set(),pairs=new Map();
  let withArtist=0,withGenre=0,withBoth=0;
  for(const e of latest.values()){
    const track=byId.get(e.id);
    const artist=clean(e.artist,180),genre=clean(e.genre,30);
    const artistLabel=knownArtist(artist)?artist:clean(track?.artist,180);
    const genreLabel=signalKey(genre)?genre:clean(track?.genre,30);
    const a=knownArtist(artistLabel),g=signalKey(genreLabel);
    if(a){artists.add(a);withArtist++;}
    if(g){genres.add(g);withGenre++;}
    if(!a||!g)continue;
    withBoth++;
    const key=JSON.stringify([a,g]);
    const row=pairs.get(key)||{artist:artistLabel,genre:genreLabel,keeps:0,passes:0,total:0,samples:[]};
    row[e.action==='like'?'keeps':'passes']++;row.total++;
    row.samples.unshift({title:clean(e.title,180)||clean(track?.title,180)||null,action:e.action});
    if(row.samples.length>ATLAS_SAMPLE_LIMIT)row.samples.pop();
    pairs.set(key,row);
  }
  const ranked=[...pairs.values()].sort((a,b)=>b.total-a.total||a.artist.localeCompare(b.artist)||a.genre.localeCompare(b.genre));
  return {decisions:latest.size,withArtist,withGenre,withBoth,artists:artists.size,genres:genres.size,
    totalPairs:ranked.length,rows:ranked.slice(0,ATLAS_PAIR_LIMIT)};
}
