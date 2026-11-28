/** Pure recommendation and taste-modeling functions. No access to DOM or storage. */
import { artistKey, chooseListeningLane } from './discovery/rotation.mjs';
import {buildPreferenceProfile,knownArtist,rankedArtistCohort} from './discovery/adaptive-ranking.mjs';
import {MAX_HISTORY,addCollectionTracks} from './collection-capacity.mjs';

export const MOODS = ['Bright', 'Warm', 'Dreamy', 'Intense', 'Reflective', 'Hopeful', 'Bold', 'Focused', 'Mysterious'];

export function createInitialState() {
  return { version: 1, history: [], favorites: [], savedTracks: [], genre: 'all', theme: 'night', sound: true, volume: 35, source: 'deezer', blind: false, language: 'all', era: 'any', discovery: 'hits', discoveryMix: 'balanced' };
}

export function computeTaste(history, catalog) {
  const lookup = new Map(catalog.map((track) => [track.id, track]));
  const genres = new Map();
  const moods = new Map();
  let recognized = 0;
  let correct = 0;
  let answered = 0;
  let liked = 0, total = 0, identifiedGenres=0, identifiedMoods=0;
  const known=value=>typeof value==='string'&&value.trim()&&!['unknown','all','fresh'].includes(value.trim().toLowerCase())?value.trim():null;
  for (const event of history) {
    if(!event?.id||!['like','pass'].includes(event.action))continue;
    total++;
    const track = lookup.get(event.id);
    const rating = (event.action === 'like' ? 3 : -1) * (event.context === 'search' ? .5 : 1);
    if (event.action === 'like') liked++;
    if (event.recognized === true) recognized++;
    if (typeof event.correct==='boolean') {
      answered++;
      if (event.correct) correct++;
    }
    // Provider defaults must never mask a real historic classification.
    const selectedGenre = known(track?.genre) || known(event.genre);
    if (selectedGenre) {
      identifiedGenres++;
      genres.set(selectedGenre, (genres.get(selectedGenre) ?? 0) + rating);
    }
    const mood = known(event.mood) || known(track?.mood);
    if (mood) {
      identifiedMoods++;
      moods.set(mood, (moods.get(mood) ?? 0) + rating);
    }
  }
  return {
    genres: [...genres].sort((a, b) => b[1] - a[1]),
    moods: [...moods].sort((a, b) => b[1] - a[1]),
    total, liked, recognized, correct, answered, identifiedGenres, identifiedMoods,
    accuracy: answered ? Math.round(correct / answered * 100) : null,
  };
}

/**
 * A lightweight contextual ranking strategy. Preferences follow likes/dislikes,
 * while a novelty bonus and artist-repetition penalty prevent a feedback loop.
 * `random` can be injected so tests are deterministic.
 */
export function selectNext(catalog, history, genre = 'all', random = Math.random, options = {}) {
  const seen = new Set(history.filter(event=>event?.id&&['like','pass'].includes(event.action)).map(event=>event.id));
  const pool = catalog.filter((track) => track?.id && !seen.has(track.id) && (genre === 'all' || track.genre === genre));
  if (!pool.length) return null;
  const profile = buildPreferenceProfile(history, options?.evidenceCatalog || catalog);
  const seedArtists = new Set((options?.seedArtists || []).map(artistKey));
  const relatedArtists = new Set((options?.relatedArtists || []).map(artistKey));
  const recentShown = (options?.recentArtists || []).slice(-4).map(artistKey).filter(Boolean);
  const artistAppearances = options?.artistAppearances || {};
  // Two passes of an artist with no corresponding Keep is a meaningful
  // negative signal. Deprioritize that artist when alternatives exist.
  const artistActions = profile.artists;
  // Hard preference for different artists, before applying soft taste scores.
  // A hundred tracks by one seed must not overpower five tracks by new artists.
  let candidates = pool;
  const acceptable=candidates.filter(t=>{
    const counts=artistActions.get(knownArtist(t.artist));
    return options?.searching || !counts || counts.keeps>0 || counts.passes<2;
  });
  if (acceptable.length) candidates=acceptable;
  const different = candidates.filter(t => !recentShown.includes(artistKey(t.artist)));
  if (different.length) candidates = different;
  if (options?.personalized) {
    const classify = t => seedArtists.has(artistKey(t.artist)) ? 'favorite' : relatedArtists.has(artistKey(t.artist)) ? 'related' : 'broad';
    const availableKinds = [...new Set(candidates.map(classify))];
    const lane = chooseListeningLane(options?.position || 0, options?.discoveryMix || 'balanced', availableKinds);
    if (lane) candidates = candidates.filter(t => classify(t) === lane);
  }
  // Prefer artists that have been heard less, with no hard empty-queue failure.
  if (candidates.length > 1) {
    const minimum = Math.min(...candidates.map(t => artistAppearances[artistKey(t.artist)] || 0));
    const underCap = candidates.filter(t => (artistAppearances[artistKey(t.artist)] || 0) <= minimum + 1);
    if (underCap.length) candidates = underCap;
  }
  const cohort=rankedArtistCohort(candidates,profile,{...options,mode:options.discoveryMix||'balanced'},random);
  if(!cohort.length)return null;
  const draw=Math.max(0,Math.min(.999999,Number(random())||0));
  return cohort[Math.floor(draw*cohort.length)].track;
}

export function recordChoice(state, { id, action, recognized = null, correct = null, mood = null, genre = null, artist = null, title = null, context = 'discovery', route = 'balanced', at = Date.now() }) {
  if (!id || !['like', 'pass'].includes(action) || state.history.some((item) => item.id === id)) return state;
  const alreadySaved=action==='like' && state.favorites.includes(id);
  const event = { id, action, recognized, correct, mood, genre, artist, ...(alreadySaved?{alreadySaved:true}:{}), ...(typeof title==='string'&&title.trim()?{title:title.trim().slice(0,180)}:{}), context: ['search','challenge'].includes(context) ? context : 'discovery', route: ['balanced','familiar','explore'].includes(route) ? route : 'balanced', at };
  return {
    ...state,
    history: [...state.history, event].slice(-MAX_HISTORY),
    favorites: action === 'like' && !alreadySaved ? [...state.favorites, id] : state.favorites,
  };
}

/** Tune Lab is independent from discovery votes. Persist its mood on the
 * saved track itself (including podium/legacy saves without history).
 * Keep an existing decision in sync without manufacturing a new one. */
export function setSavedTrackMood(state,track,mood) {
  if(!track?.id||!state.favorites.includes(track.id)||!MOODS.includes(mood))return state;
  const next=addCollectionTracks(state,[track]);
  return {...next,
    savedTracks:next.savedTracks.map(item=>item.id===track.id?{...item,mood}:item),
    history:next.history.map(event=>event.id===track.id?{...event,mood}:event)};
}

export function removeFavorite(state, id) {
  return { ...state, favorites: state.favorites.filter((value) => value !== id) };
}

/** Reverse a Collection removal without replaying a listening decision.
 * Reinstate the original save order and never introduce a duplicate.
 */
export function restoreRemovedFavorite(state, id, index) {
  if (typeof id !== 'string' || !id || state.favorites.includes(id)) return state;
  const favorites = state.favorites.slice();
  const position = Number.isInteger(index) ? Math.max(0, Math.min(index, favorites.length)) : favorites.length;
  favorites.splice(position, 0, id);
  return { ...state, favorites };
}

export function restoreLastChoice(state) {
  if (!state.history.length) return state;
  const history = state.history.slice(0, -1);
  const undone = state.history.at(-1);
  return { ...state, history, favorites: undone.action === 'like' && undone.alreadySaved !== true ? state.favorites.filter((id) => id !== undone.id) : state.favorites };
}
