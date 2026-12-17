/** Index loaded recordings without changing insertion order or object identity. */
export function createCatalogIndex(){
  const byId=new Map();
  let revision=0;
  return {
    get revision(){return revision;},
    get:id=>byId.get(id)??null,
    has:id=>byId.has(id),
    add(track){
      if(!track?.id||byId.has(track.id))return false;
      byId.set(track.id,track);revision++;return true;
    },
    update(id,patch){
      const track=byId.get(id);if(!track)return false;
      if(!Object.entries(patch).some(([key,value])=>track[key]!==value))return false;
      Object.assign(track,patch);revision++;return true;
    }
  };
}
/** Reuse eligible saved identities until the immutable favorites array or
 * loaded catalog revision changes. Recovery of missing metadata invalidates it. */
export function createSavedEligibilityCache(index,eligible){
  let priorFavorites=null,priorRevision=-1,priorResult=[];
  return favorites=>{
    if(priorFavorites===favorites&&priorRevision===index.revision)return priorResult;
    const rows=[];
    for(const id of new Set([...favorites].reverse())){
      const track=index.get(id);
      if(track&&eligible(track))rows.push(track);
    }
    priorFavorites=favorites;priorRevision=index.revision;priorResult=rows;
    return rows;
  };
}
