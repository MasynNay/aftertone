/** Opt-in, in-memory discovery recap. No persistence, clocks, audio duration,
 * or provider work. Automatic completions are events, not unique songs. */
export function createSessionRecap(){
  return {automatic:0,next:0,unavailable:0,choices:[]};
}
const valid=e=>typeof e?.id==='string'&&e.id&&['like','pass'].includes(e.action)&&Number.isSafeInteger(e.at);
const same=(a,b)=>a.id===b.id&&a.at===b.at&&a.action===b.action;
export function noteRecapEvent(recap,kind,event){
  if(!recap)return recap;
  if(['automatic','next','unavailable'].includes(kind))return {...recap,[kind]:Math.min(Number.MAX_SAFE_INTEGER,recap[kind]+1)};
  if(kind!=='choice'||!valid(event)||recap.choices.some(e=>same(e,event)))return recap;
  return {...recap,choices:[...recap.choices,{id:event.id,at:event.at,action:event.action}]};
}
export function reconcileRecapChoices(recap,history=[]){
  if(!recap||!recap.choices.length)return recap;
  const retained=new Map(history.filter(valid).map(e=>[e.id,e]));
  const choices=recap.choices.filter(e=>{const current=retained.get(e.id);return current&&same(e,current);});
  return choices.length===recap.choices.length?recap:{...recap,choices};
}
export function sessionRecapCounts(recap){
  const choices=recap?.choices||[];
  const keeps=choices.filter(e=>e.action==='like').length;
  return {automatic:recap?.automatic??0,next:recap?.next??0,unavailable:recap?.unavailable??0,keeps,passes:choices.length-keeps};
}
