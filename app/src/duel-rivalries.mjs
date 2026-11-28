/** Read-only head-to-head records from completed local competitions.
 * A fresh rematch starts at zero and preserves the original archive. */
import {createTournament} from './duels.mjs';
import {csvRows} from './csv.mjs';
const pairKey=(a,b)=>JSON.stringify([a,b].sort());
export function createRematch(original,{id,createdAt=Date.now()}={}){
  if(original?.status!=='complete'||!original.podium)throw new Error('Finish the original tournament before starting a rematch.');
  if(id===original.id)throw new Error('A rematch requires a new tournament ID.');
  const name=String(original.name||'Music Duels').replace(/^(Rematch · )+/,'').slice(0,55);
  return createTournament({id,name:'Rematch · '+name,tracks:original.entries,
    kind:original.kind,themeId:original.themeId,format:original.format||'knockout',createdAt});
}
export function rivalryRecords(tournaments=[],{excludeId=null}={}){
  const pairs=new Map(),seen=new Set();
  for(const t of tournaments){
    if(t?.status!=='complete'||!t.id||t.id===excludeId||seen.has(t.id)||!Array.isArray(t.entries)||!Array.isArray(t.rounds))continue;
    seen.add(t.id);
    const entries=new Map(t.entries.map(e=>[e.id,e]));
    for(const m of [...t.rounds.flat(),...(t.thirdPlace?[t.thirdPlace]:[])]){
      if(!m||m.a===m.b||!entries.has(m.a)||!entries.has(m.b)||![m.a,m.b].includes(m.winner))continue;
      const key=pairKey(m.a,m.b),[a,b]=JSON.parse(key);
      let row=pairs.get(key);
      if(!row){row={key,a:entries.get(a),b:entries.get(b),aWins:0,bWins:0,matches:0,lastAt:0,lastWinner:null,lastEventId:null,lastEventName:''};pairs.set(key,row);}
      row.matches++;
      if(m.winner===a)row.aWins++;else row.bWins++;
      const at=Number.isFinite(m.decidedAt)?m.decidedAt:Number.isFinite(t.finishedAt)?t.finishedAt:0;
      if(row.lastEventId===null||at>=row.lastAt){
        row.lastAt=at;row.lastWinner=m.winner;row.lastEventId=t.id;row.lastEventName=t.name;
        row.a=entries.get(a);row.b=entries.get(b);
      }
    }
  }
  return [...pairs.values()].sort((a,b)=>b.matches-a.matches||Math.abs(a.aWins-a.bWins)-Math.abs(b.aWins-b.bWins)||b.lastAt-a.lastAt||a.key.localeCompare(b.key));
}
export function headToHead(tournaments,a,b,excludeId=null){
  if(!a||!b||a===b)return null;
  const r=rivalryRecords(tournaments,{excludeId}).find(row=>row.key===pairKey(a,b));
  if(!r)return null;
  return {firstWins:r.a.id===a?r.aWins:r.bWins,secondWins:r.a.id===a?r.bWins:r.aWins,matches:r.matches,lastWinner:r.lastWinner,lastEventName:r.lastEventName};
}
export function rivalryCsv(tournaments){
  return csvRows([['Track A','Artist A','Track B','Artist B','A Wins','B Wins','Matches','Latest Tournament'],
    ...rivalryRecords(tournaments).filter(r=>r.matches>=2).map(r=>[r.a.title,r.a.artist,r.b.title,r.b.artist,r.aWins,r.bWins,r.matches,r.lastEventName])]);
}
