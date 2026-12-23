/** Optional tab-only automatic preview budget. No timer, votes or storage. */
export const PREVIEW_LIMITS=Object.freeze([0,5,10,20,30]);
export function previewBudget(limit=0){
  return {limit:PREVIEW_LIMITS.includes(limit)?limit:0,completed:0,reached:false};
}
export function completeBudgetPreview(budget){
  if(budget.reached)return budget;
  const completed=budget.completed+1;
  return {...budget,completed,reached:budget.limit>0&&completed>=budget.limit};
}
export function budgetLabel(budget){
  if(budget.reached)return 'Limit reached · Press Play to begin a new session';
  return budget.limit?budget.completed+' of '+budget.limit+' automatic previews completed':budget.completed+' automatic preview'+(budget.completed===1?'':'s')+' completed · Unlimited';
}
