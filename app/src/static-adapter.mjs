/**
 * Static-site adapter for AFTERTONE's original API contract.
 *
 * GitHub Pages has no server-side code. Deezer's public metadata API exposes
 * JSONP; we request that API directly (only api.deezer.com is allowed), and
 * leave playback on Deezer's CDN without caching/redistribution.
 *
 * JSONP executes code served by Deezer. Do not use this adapter with third-
 * party/untrusted hosts or authenticated requests. For a fully server-backed
 * deployment prefer the original Node.js server and provider authorization.
 */
import {fetchDeezerPage,resolveDeezerPreview} from './deezer.mjs';
import {loadDeezerChallengeTracks} from './challenge-tracks.mjs';
import {fetchRelatedArtists as fetchDeezerRelatedArtists} from './related-artists.mjs';
import {importPlaylistLink} from './playlist-links.mjs';
import {lookupLyrics} from './lyrics.mjs';
import {STARTER_TRACKS,GENRES} from './catalog.mjs';

const HOST='https://api.deezer.com';
let requestSerial=0;
const TIMEOUT_MS=10000;
// Removing a canceled <script> does not guarantee that an already downloaded
// JSONP response won't execute. Keep a short-lived no-op callback so late
// script execution cannot throw a global page error or mutate the new session.
// The callbacks are strictly bounded and expire automatically.
const RETIRED_JSONP_MS=15000;
const MAX_RETIRED_JSONP=48;
const retiredJSONP=new Map();
function discardRetiredJSONP(name) {
  const entry=retiredJSONP.get(name);
  if (!entry) return;
  retiredJSONP.delete(name);
  clearTimeout(entry.timer);
  if (entry.scope[name]===entry.ignore) {
    try {delete entry.scope[name];} catch {entry.scope[name]=undefined;}
  }
}
function retireJSONPCallback(name,scope) {
  const ignore=()=>{};
  scope[name]=ignore;
  const timer=setTimeout(()=>discardRetiredJSONP(name),RETIRED_JSONP_MS);
  timer.unref?.(); // In Node tests, cleanup must not hold open the process.
  retiredJSONP.set(name,{scope,ignore,timer});
  while (retiredJSONP.size>MAX_RETIRED_JSONP)
    discardRetiredJSONP(retiredJSONP.keys().next().value);
}

/**
 * Call only the public Deezer API, never a caller-supplied script domain.
 * Callback names are generated internally, not taken from URL parameters.
 */
export function deezerJSONP(input,{signal,timeoutMs=TIMEOUT_MS}={}){
  const u=new URL(String(input),HOST);
  if(u.origin!==HOST || u.username || u.password || u.port || !/^\/[a-z0-9/_.%-]+$/i.test(u.pathname)){
    return Promise.reject(new Error('Blocked an unexpected Deezer API URL'));
  }
  if(signal?.aborted) return Promise.reject(new DOMException('Request canceled','AbortError'));
  const callback=`__aftertoneDeezer_${++requestSerial}`;
  const scope=window;
  u.searchParams.set('output','jsonp');u.searchParams.set('callback',callback);
  // Each caller owns its own callback, timeout and abort lifecycle.
  // Sharing a Promise lets one listener abort another identical request.
  const promise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    let completed=false,timer;
    function finish(error,payload){
      if(completed)return;
      completed=true;
      clearTimeout(timer);
      signal?.removeEventListener('abort',abort);
      script.remove();
      if (error && (error.name==='AbortError' || error.message==='Deezer did not respond. Try again.')) {
        // The browser may still execute already-fetched JSONP after script.remove().
        retireJSONPCallback(callback,scope);
      } else {
        try{delete scope[callback];}catch{scope[callback]=undefined;}
      }
      if(error)reject(error);else resolve(payload);
    }
    const abort=()=>finish(new DOMException('Request canceled','AbortError'));
    scope[callback]=payload=>finish(null,payload);
    script.onerror=()=>finish(new Error('Deezer catalog was unreachable. Please try again.'));
    timer=setTimeout(()=>finish(new Error('Deezer did not respond. Try again.')),timeoutMs);
    signal?.addEventListener('abort',abort,{once:true});
    script.async=true;
    script.referrerPolicy='no-referrer';
    script.src=u.href;
    try{
      document.head.append(script);
    }catch(error){
      // A blocked/failed script insertion must release callback, listener and timer.
      finish(error);
    }
  });
  return promise;
}

async function deezerFetch(url,options={}){
  const data=await deezerJSONP(url,options);
  return new Response(JSON.stringify(data),{status:200,headers:{'content-type':'application/json'}});
}
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});

async function routeApi(url,options={}){
  const p=url.searchParams;
  // Preserve caller cancellation through every Deezer lookup, including
  // on-demand previews, imported playlists and related-artist lookups.
  // Combine it with each provider helper's own per-request timeout.
  const providerFetcher=(input,requestOptions={})=>deezerFetch(input,{
    ...requestOptions,
    signal:options.signal
      ? AbortSignal.any([options.signal,requestOptions.signal].filter(Boolean))
      : requestOptions.signal,
  });
  try{
    if(url.pathname==='/api/health')return json({status:'ok',name:'AFTERTONE',version:'0.11.0',mode:'static-deezer'});
    if(url.pathname==='/api/catalog')return json({tracks:STARTER_TRACKS,count:STARTER_TRACKS.length,live:true,genres:GENRES,provider:'deezer',providers:['deezer'],expandable:true,youtubeConfigured:false,featuredCount:0,note:'Live Deezer catalog metadata; on-demand preview audio from Deezer. No music files are hosted by AFTERTONE.'});
    if(url.pathname==='/api/discover'){
      if((p.get('source')||'deezer')!=='deezer')return json({error:'Only Deezer discovery is configured on this public site.'},400);
      const result=await fetchDeezerPage(p.get('genre')||'all',p.get('cursor')||'0',providerFetcher,p.get('q')||'',p.get('language')||'all',p.get('era')||'any',p.get('seed_artist')||'');
      return json(result);
    }
    if(url.pathname==='/api/challenge-tracks')return json(await loadDeezerChallengeTracks(p.get('ids')||'',providerFetcher));
    if(url.pathname==='/api/audio'){
      const id=p.get('id')||'';
      if(!/^deezer:[1-9]\d{0,19}$/.test(id))return json({error:'Preview unavailable for this track.'},404);
      return json(await resolveDeezerPreview(id.slice(7),providerFetcher));
    }
    if(url.pathname==='/api/related-artists')return json(await fetchDeezerRelatedArtists(p.get('artist')||'',providerFetcher));
    if(url.pathname==='/api/playlist-link')return json(await importPlaylistLink(p.get('url')||'',providerFetcher));
    if(url.pathname==='/api/lyrics'){
      // Browser-safe public LRCLIB calls, no embedded key or restricted headers.
      const fetcher=(link,options={})=>fetch(link,{headers:{Accept:'application/json','Lrclib-Client':'AFTERTONE/0.10'},signal:options.signal});
      return json(await lookupLyrics({artist:p.get('artist')||'',title:p.get('title')||'',duration:Number(p.get('duration'))||0},fetcher,undefined,{signal:options.signal}));
    }
    return json({error:'Endpoint unavailable on static hosting.'},404);
  }catch(error){
    // Cancellation is not a provider failure. The caller must see AbortError
    // rather than a 502 that triggers an unnecessary retry or error banner.
    if(error?.name==='AbortError')throw error;
    const code=error?.status===429 ? 429 : error?.code==='SPOTIFY_AUTH_REQUIRED'?422:502;
    return json({error:String(error?.message||'Music service unavailable').slice(0,260)},code);
  }
}

/** Fetch original API routes. Local Node development still uses the server. */
export function apiFetch(input,options={}){
  const init=options??{};
  // Match fetch's string, URL and Request inputs. A Request owns its signal;
  // an explicitly supplied init.signal takes precedence just like fetch().
  const requestInput=input && typeof input==='object' && typeof input.url==='string' ? input : null;
  const raw=typeof input==='string' ? input
    : requestInput?.url ?? (input && typeof input.href==='string' ? input.href : null);
  if(typeof raw!=='string')return fetch(input,init);
  const url=new URL(raw,location.href);
  // Only intercept this site's API. An unrelated origin may legitimately use
  // the same /api/ path and must retain native fetch routing and semantics.
  if(url.origin!==new URL(location.href).origin)return fetch(input,init);
  if(!url.pathname.startsWith('/api/'))return fetch(input,init);
  if(['localhost','127.0.0.1'].includes(location.hostname)&&location.port==='4173')return fetch(input,init);
  const requestOptions=requestInput && init.signal===undefined
    ? {...init,signal:requestInput.signal}
    : init;
  // Match native fetch for already canceled requests, even when a static
  // endpoint can respond without contacting a provider.
  if(requestOptions.signal?.aborted)
    return Promise.reject(requestOptions.signal.reason ?? new DOMException('Request canceled','AbortError'));
  const method=String(init.method??requestInput?.method??'GET').toUpperCase();
  if(method!=='GET')return Promise.resolve(json({error:'Only GET requests are supported by the public API adapter.'},405));
  return routeApi(url,requestOptions);
}
