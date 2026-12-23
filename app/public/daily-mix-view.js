import {dailyMixReason} from '../src/discovery/daily-mix.mjs';
import {html} from './view-utils.js';

export function dailyMixPanel(session,blind,lookup){
  const active=session?.index>=0;
  const plan=session?.plan;
  const count=plan?.entries.length||0;
  const open=Boolean(session?.open);
  const position=active?session.index+1:0;
  const description=active
    ? 'Track '+position+' of '+count+(position===count?' · Last track':'')
    : 'Up to 12 artists from your current path';
  const entry=(item,i)=>{
    // No hidden identities, IDs, source labels or per-track evidence in Blind mode.
    const song=blind?null:lookup(item.id);
    return `<li ${active&&i===session.index?'aria-current="step"':''}>
      <span class="mix-number" aria-hidden="true">${String(i+1).padStart(2,'0')}</span>
      <div><strong>${blind?'Mystery track '+(i+1):html(song?.title)}</strong>
      ${blind?'':`<span>${html(song?.artist)}</span><small>${html(dailyMixReason(item))}</small>`}</div></li>`;
  };
  return `<div class="mix-bar">
    <div class="mix-label"><span class="mix-mark" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
      <div><h2 id="mix-heading">Daily Mix</h2><span role="status">${description}</span></div></div>
    <div class="mix-actions">
      <button type="button" id="mix-toggle" data-action="mix-toggle" class="secondary-button"
        aria-controls="mix-details" aria-expanded="${open}">${open?'Hide lineup':active?'Show lineup':'Preview mix'}</button>
      ${active?'<button type="button" class="secondary-button" id="mix-exit" data-action="mix-exit">Leave mix</button>':''}
    </div></div>
    ${active?`<div class="mix-steps" aria-hidden="true">${plan.entries.map((_,i)=>`<i class="${i===session.index?'here':i<session.index?'past':''}"></i>`).join('')}</div>`:''}
    <div id="mix-details" ${open?'':'hidden'}>${open?`
      <p>${html(plan.day)} UTC · ${count} of ${plan.requested} picks · ${plan.coverage.eligible} eligible tracks at preview</p>
      ${session.notice?`<p role="status">${html(session.notice)}</p>`:''}
      ${count?`<p>${blind?'Names and reasons are hidden in Blind mode.':'One pick per artist. Reasons use your retained Keeps and Passes.'}
        ${plan.shortfall?'Fewer eligible artists are loaded for this path.':''} Preview availability is checked on playback.</p>
        ${active?'':'<button type="button" class="accent-button" id="mix-start" data-action="mix-start">Play Daily Mix</button>'}
        <ol class="mix-list">${plan.entries.map(entry).join('')}</ol>`
        :'<p>No new artists fit right now. Find more songs or try a different path.</p>'}
      ${active?'':'<button type="button" class="secondary-button" id="mix-refresh" data-action="mix-refresh">Refresh from loaded songs</button>'}
    `:''}</div>`;
}
