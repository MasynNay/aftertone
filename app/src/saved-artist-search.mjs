/** A saved artist shortcut is an editable search draft, not a new
 * preference seed or an automatic provider query. */
import {knownArtist} from './discovery/adaptive-ranking.mjs';
export function savedArtistSearchDraft(id,favorites=[],lookup=()=>null){
  if(typeof id!=='string'||!favorites.includes(id))return '';
  const artist=lookup(id)?.artist;
  if(typeof artist!=='string'||!knownArtist(artist))return '';
  const value=artist.trim();
  // Do not silently truncate an artist into a different search.
  return value.length<=90&&!/[\u0000-\u001f\u007f]/.test(value)?value:'';
}
