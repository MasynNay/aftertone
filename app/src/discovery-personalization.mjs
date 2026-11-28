/** Local-only first-run artist choices and discovery-pool boundaries. */
import {artistKey} from './discovery/rotation.mjs';
import {buildPreferenceProfile,knownArtist,affinity} from './discovery/adaptive-ranking.mjs';
const canonical = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim().toLowerCase();

export function parseFavoriteArtists(value, max=5) {
  const output=[]; const seen=new Set();
  for (const raw of (Array.isArray(value) ? value : String(value || '').split(/[\n,;]+/))) {
    if(typeof raw!=='string')continue;
    const artist=raw.replace(/[<>]/g,'').replace(/\s+/g,' ').trim().slice(0,75);
    const key=canonical(artist);
    if (!artist || artist.length < 2 || /^https?:\/\//i.test(artist) || seen.has(key)) continue;
    output.push(artist);seen.add(key);
    if (output.length>=max) break;
  }
  return output;
}

export function artistSeedProfile(artists) {
  const chosen=parseFavoriteArtists(artists);
  return { artists:chosen.map(artist=>({artist,count:1})), seenTracks:new Set(), totalSongs:0, artistCount:chosen.length };
}

/** A search is a separate lane. Nothing from a prior search leaks into fresh discovery. */
export function fromActiveFeed(track, activeIds, source='deezer') {
  return Boolean(track && activeIds?.has(track.id) && track.source === source);
}

/** A maximum of a few user-liked artists influences requests, never searches alone. */
export function likedArtistLanes(history, limit=8) {
  // Older callers may supply only an artist and a choice, rather than a
  // retained track ID. Keep that helper contract while the app supplies IDs.
  const events=(history||[]).filter(Boolean).map((h,i)=>({...h,id:h.id||'legacy-lane:'+i}));
  const profile=buildPreferenceProfile(events);
  const names=new Map(),weights=new Map();
  for(const h of profile.events){
    const key=knownArtist(h.artist);
    if(h.action!=='like'||!key)continue;
    if(!names.has(key))names.set(key,h.artist);
    weights.set(key,(weights.get(key)||0)+(h.context==='search'?.5:h.context==='challenge'?.35:1));
  }
  return [...profile.artists.entries()].filter(([key,row])=>row.keeps>0&&names.has(key))
    .sort((a,b)=>affinity(b[1])-affinity(a[1])||b[1].likeWeight-a[1].likeWeight)
    .slice(0,limit).map(([key])=>({artist:names.get(key),reason:'Because you kept a song by this artist',weight:Math.min(3,weights.get(key))}));
}
