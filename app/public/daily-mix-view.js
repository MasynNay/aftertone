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
    const status=session.run?.picks[i]?.status;
    const progress=active&&i===session.index?'Current pick':outcomeLabels[status];
    return `<li ${active&&i===session.index?'aria-current="step"':''}>
      <span class="mix-number" aria-hidden="true">${String(i+1).padStart(2,'0')}</span>
      <div><strong>${blind?'Mystery track '+(i+1):html(song?.title)}</strong>
      ${blind?'':`<span>${html(song?.artist)}</span><small>${html(dailyMixReason(item))}</small>`}
      ${progress?`<small class="mix-outcome">${progress}</small>`:''}</div></li>`;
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

const outcomeLabels={kept:'Kept',passed:'Passed',skipped:'Skipped',unavailable:'Unavailable',unrated:'Unrated',pending:'Not reached'};

export function mixRecapPanel(recap,results,blind,lookup,lists){
  const {counts,picks}=results;
  const {open,destination,positions,added}=recap;
  const available=picks.filter(p=>p.selectable);
  const row=({index,id,status,selectable})=>{
    const song=blind?null:lookup(id);
    const check=selectable&&!added;
    const name=blind?'Mystery track '+(index+1):song?.title||'Track '+(index+1);
    const tag=check?'label':'div';
    return `<li><${tag} class="mix-result">
      <span class="mix-number" aria-hidden="true">${String(index+1).padStart(2,'0')}</span>
      <span class="mix-track"><strong>${html(name)}</strong>${song?`<span>${html(song.artist)}</span>`:''}</span>
      ${check?`<input type="checkbox" id="mix-pick-${index}" data-mix-pick="${index}" ${positions.has(index)?'checked':''}>`
        :`<small>${outcomeLabels[status]}</small>`}
    </${tag}></li>`;
  };
  const others=picks.filter(p=>!p.selectable&&p.status!=='pending');
  return `<div class="mix-recap">
    <div class="mix-bar"><strong>Last mix · ${counts.kept} kept · ${counts.passed} passed</strong>
      <button type="button" class="secondary-button" id="mix-results-toggle" data-action="mix-results-toggle"
        aria-expanded="${open}" aria-controls="mix-results">${open?'Hide recap':'Review mix'}</button></div>
    <div id="mix-results" ${open?'':'hidden'}>${open?`
      <p>${html(recap.run.day)} UTC · ${picks.length} picks · This recap lasts until you start another mix or leave this path.</p>
      <dl class="mix-totals">${Object.entries(counts).filter(([key,n])=>n||['kept','passed','skipped'].includes(key))
        .map(([key,n])=>`<div><dt>${outcomeLabels[key]}</dt><dd>${n}</dd></div>`).join('')}</dl>
      ${blind?'<p>Blind mode hides song and artist names.</p>':''}
      ${added?`<div class="mix-bar"><p role="status" id="mix-success" tabindex="-1">Added ${added} ${added===1?'song':'songs'} to your playlist.</p>
        <button type="button" class="accent-button" id="mix-view-playlist" data-action="mix-view-playlist">View playlist</button></div>`:''}
      ${available.length?`<form id="mix-save">
        <fieldset><legend>${added?'Your Keeps':'Choose Keeps for a playlist'}</legend>
          <ul class="mix-results-list">${available.map(row).join('')}</ul>
        </fieldset>
        ${added?'':`<div class="mix-editor">
          ${lists.length?`<label>Destination<select id="mix-destination">
            <option value="">New playlist</option>
            ${lists.map(p=>`<option value="${html(p.id)}" ${p.id===destination?'selected':''}>${html(p.name)}</option>`).join('')}
          </select></label>`:''}
          ${destination?'':`<label>Playlist name<input type="text" id="mix-name" maxlength="60" required value="${html(recap.name)}"></label>`}
          <button type="submit" class="accent-button" id="mix-submit" ${positions.size?'':'disabled'}>${destination?'Add to playlist':'Create playlist'}</button>
        </div><p id="mix-selection" role="status">${positions.size} selected · Keeps stay in your Collection.</p>
        <p id="mix-save-error" role="alert">${html(recap.error)}</p>`}
      </form>`:'<p>No saved Keeps from this mix.</p>'}
      ${others.length?`<details id="mix-others" ${recap.expanded?'open':''}><summary id="mix-others-toggle">Other picks (${others.length})</summary>
        <ul class="mix-results-list">${others.map(row).join('')}</ul></details>`:''}
      <button type="button" class="secondary-button" id="mix-dismiss" data-action="mix-dismiss">Dismiss recap</button>
    `:''}</div></div>`;
}
