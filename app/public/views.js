import { computeTaste } from '../src/taste.mjs';
import {collectionFacets,collectionPageModel,collectionSearchKey} from '../src/collection-pagination.mjs';
import {buildSavedQueue} from '../src/saved-playback.mjs';
import {rediscoveryPlans,REDISCOVERY_LIMIT} from '../src/rediscovery.mjs';
import {savedArtistSearchDraft} from '../src/saved-artist-search.mjs';
import {smartPlaylists} from '../src/smart-playlists.mjs';
import {personalPlaylists,playlistAvailability,playlistBulkPlan,MAX_PERSONAL_PLAYLISTS,MAX_PLAYLIST_MEMBERS} from '../src/personal-playlists.mjs';
import {collectionInsights} from '../src/collection-insights.mjs';
import {listeningRecap,tasteEvolution} from '../src/listening-recap.mjs';
import {listeningJournal} from '../src/listening-journal.mjs';
import {discoveryTrails} from '../src/discovery-trails.mjs';
import {discoveryAtlas,atlasEvidenceGraph,atlasBridgeSearchDraft,atlasConnectionHistory,atlasRetrospective} from '../src/discovery-atlas.mjs';
import {ATLAS_JOURNEY_LIMIT,atlasJourneyDraft,atlasJourneyExport} from '../src/atlas-journey.mjs';
import {eligibleChallengeTracks,challengeLibraryPage,defaultChallengeDraft,reconcileChallengeDraft,MAX_CHALLENGE_TRACKS} from '../src/challenge-draft.mjs';
import {PREVIEW_LIMITS,budgetLabel,previewBudget} from '../src/discovery/preview-budget.mjs';
import {sessionRecapCounts} from '../src/discovery/session-recap.mjs';
import {discoveryProfile} from '../src/discovery-profile.mjs';
import {soundDNA} from '../src/sound-dna.mjs';
import {achievementCabinet,filterAchievements} from '../src/achievements.mjs';
import {discoveryMissions} from '../src/discovery-missions.mjs';
import { getPassportProgress } from '../src/discovery/passport.mjs';
import { firstListenAction } from '../src/discovery/first-listen.mjs';
import { PATH_DESCRIPTIONS } from '../src/discovery/mode-engine.mjs';
import {queueStatus} from '../src/discovery/auto-refill.mjs';
import { html, plural, clamp, urlSafe, h32, shade, tag } from './view-utils.js';

/**
 * Side-effect-free page templates. The caller passes a state snapshot, making
 * rendering deterministic and easy to test independently of the DOM.
 */
export const TASTE_SECTIONS=Object.freeze([
  ['sound-dna-heading','Sound DNA'],['discovery-profile-heading','Recommendations'],
  ['discovery-atlas-heading','Discovery Atlas'],['achievement-heading','Achievements'],['missions-heading','Discovery Missions'],['recap-heading','Listening Recap'],
  ['taste-evolution-heading','Taste Evolution'],['discovery-trails-heading','Discovery Trails'],
  ['journal-heading','Listening Journal']
].map(row=>Object.freeze(row)));

export function createViews({ state, catalog, catalogLookup=null, current, allGenres, challengeIds=[], challengeResponses=[], challengeSkippedIds=new Set(), challengeRecovery=null, challengeDraft=null, challengeFilterQuery='', challengePage=1, challengeDraftSaved=false, challengeDraftCustomized=false, catalogWarning, catalogLive, collectionQuery='', collectionSort='recent', collectionPage=1, collectionGenre='all', collectionMood='all', personalPlaylistId='',personalPlaylistPage=1,smartPlaylistId='recent', journalFilter='all',journalPage=1,journalPath='all',journalQuery='',journalDate='all',recapPeriod='all',removedFavorite = null,collectionRecovery=null, feed = {}, availableSources = ['mix', 'audius', 'commons'], searchQuery = '', searchDraft = searchQuery, sourceLabel = 'All sources', seedInfo = { active:false, kind:'playlist', ready:false, count:0, artists:0, related:0, hasArtists:false }, quizSession=null, quizStats={answered:0,correct:0}, tournaments=[], achievementFilter='all', profileDimension='artists',profileDirection='all',missionPeriod='7',activeMission='',sessionRecap=null,atlasPeriod='all',atlasDirection='all',atlasSelectedKey='',atlasBridgeKey='',atlasJourney=[],atlasJourneyUndo=null,atlasHistoryPeriod='7',retrospectiveReport=null }) {
  // One index per render avoids searching the full catalog for every saved
  // song. Keep the FIRST matching entry, matching the previous .find behavior.
  let byId=null;
  const lookup=catalogLookup||((id)=>{
    if(!byId){
      byId=new Map();
      for(const track of catalog)if(track?.id&&!byId.has(track.id))byId.set(track.id,track);
    }
    return byId.get(id)??null;
  });
function waveform(id) {
  let seed = h32(id);
  return Array.from({ length: 64 }, (_, i) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const height = 6 + Math.round((seed % 100) / 100 * (i > 5 && i < 59 ? 42 : 24));
    return `<i style="--height:${height}px;--delay:-${(i % 9) * 0.13}s" aria-hidden="true"></i>`;
  }).join('');
}

function renderListeningCard() {
  const isBlind = Boolean(state.blind || challengeIds.length > 0);
  if(challengeIds.length && challengeRecovery?.waiting) {
    const {available,requested,loading,canRetry,failed}=challengeRecovery;
    const status=loading
      ? 'Checking the shared songs with Deezer. No choices have been recorded.'
      : available
        ? available+' of '+requested+' shared songs available. The other '+(requested-available)+' '+(requested-available===1?'song is':'songs are')+' unavailable right now.'
        : 'None of the '+requested+' shared '+(requested===1?'song is':'songs are')+' available right now.';
    const heading=loading?'Checking Shared Songs…'
      : available?'Some Shared Songs Are Unavailable':'Shared Challenge Unavailable';
    const guidance=loading?''
      : failed?'The music provider could not complete the request. Your original challenge link is unchanged.'
      : !canRetry?'These recordings cannot be resolved through the current public music source.'
      : 'You can retry missing recordings without changing the link or making a vote.';
    return `<section class="empty-state discovery-empty-state challenge-recovery" role="region" aria-labelledby="challenge-recovery-heading">
      <div class="empty-icon" aria-hidden="true">${loading?'♫':'◎'}</div>
      <h2 id="challenge-recovery-heading" tabindex="-1">${heading}</h2>
      <p id="challenge-recovery-status" role="status" aria-live="polite" aria-atomic="true">${status}</p>
      ${guidance?`<p>${guidance}</p>`:''}
      <div class="empty-actions">
        ${canRetry?`<button type="button" class="accent-button" data-action="retry-shared-challenge" ${loading?'disabled':''}>${loading?'Checking…':'Retry Missing Songs'}</button>`:''}
        ${available?`<button type="button" class="${canRetry?'secondary-button':'accent-button'}" data-action="continue-shared-challenge" ${loading?'disabled':''}>Play ${available} Available ${available===1?'Song':'Songs'}</button>`:''}
        <button type="button" class="secondary-button" data-action="exit-challenge">Back to Discovery</button>
      </div>
    </section>`;
  }
  if (!current) {
    const failedClips=challengeIds.length ? challengeSkippedIds.size : 0;
    const challengeDone = challengeIds.length > 0 &&
      challengeResponses.length + failedClips >= challengeIds.length;
    const liked = challengeResponses.filter((item) => item.action === 'like').length;
    const narrowed=state.genre!=='all' || state.language!=='all' || state.era!=='any';
    const otherPath=state.discoveryMix==='familiar' ? 'balanced' : state.discoveryMix==='balanced' ? 'explore' : 'balanced';
    const otherName=otherPath==='explore' ? 'Wild Card' : 'New Territory';
    const heading=challengeDone ? (failedClips ? 'Challenge Finished' : 'Challenge Complete') : feed.loading ? 'Finding Your Next Song…' :
      feed.error ? 'Music Is Temporarily Unavailable' :
      searchQuery ? 'No Matching Songs Found' : 'Ready for a Different Direction?';
    const explanation=challengeDone ? `${challengeResponses.length
      ? 'You kept '+liked+' of '+challengeResponses.length+' rated songs.'
      : 'No songs were rated.'}${failedClips ? ' '+failedClips+' '+(failedClips===1?'preview was':'previews were')+' unplayable and not counted as '+(failedClips===1?'a Pass':'Passes')+'.' : ' Your ears have spoken.'}${challengeRecovery?.skipped ? ' '+challengeRecovery.skipped+' shared '+(challengeRecovery.skipped===1?'song was':'songs were')+' unavailable when the challenge started.' : ''}` :
      feed.loading ? 'Searching for real music from your selected provider. Your saved songs stay safe.' :
      feed.error ? html(feed.error)+(feed.retryFailures ? ' Automatic discovery retries slow down during repeated outages (up to three minutes). Retry Discovery remains available whenever you want to try again.' : '') :
      searchQuery ? `No recordings matched “${html(searchQuery)}” with the current filters. Try a broader search or listening path.` :
      'This listening path has no new matches right now. Try another path, broaden filters, or search an artist.';
    const actions=challengeDone ? '<button type="button" class="accent-button" data-action="exit-challenge">Back to Discovery →</button>' :
      `<div class="empty-actions">
        <button type="button" class="accent-button" data-action="load-more" ${feed.loading ? 'disabled' : ''}>${feed.loading ? 'Searching…' : feed.error ? 'Retry Discovery' : searchQuery ? 'Retry Search ↻' : 'Find More Songs ↻'}</button>
        ${!feed.loading && searchQuery ? '<button type="button" class="secondary-button" data-action="clear-search">Clear Search</button>' : ''}
        ${!feed.loading && narrowed ? '<button type="button" class="secondary-button" data-action="reset-discovery-filters">Broaden Filters</button>' : ''}
        ${!feed.loading ? `<button type="button" class="secondary-button" data-path="${otherPath}">Try ${otherName}</button>` : ''}
        ${!feed.loading && !searchQuery ? '<button type="button" class="secondary-button" data-action="focus-music-search">Search for an Artist</button>' : ''}
        ${!challengeIds.length && feed.canRevisit ? '<button type="button" class="secondary-button" data-action="previous-unrated">← Previous unrated preview</button>' : ''}
      </div>`;
    return `<div class="empty-state discovery-empty-state" role="status" aria-live="polite"><div class="empty-icon" aria-hidden="true">${challengeDone ? '✦' : feed.loading ? '♫' : '◎'}</div><h2>${heading}</h2><p>${explanation}</p>${actions}</div>`;
  }
  // Keep retry help truthful for the selected provider (local installs are not Deezer-only).
  const previewRecoveryHelp = challengeIds.length
    ? 'This shared preview could not play. Retry it, or skip this recording without counting a Pass.'
    : current.source === 'deezer'
    ? 'This Deezer preview is unavailable. Retry a fresh provider link or skip without counting it as a Pass.'
    : current.source === 'jellyfin'
      ? 'Your Jellyfin stream is unavailable. Check your media server, retry, or skip without counting it as a Pass.'
      : 'This preview is unavailable from its music source. Retry the preview or skip without counting it as a Pass.';
  const trackReason = current.seedReason || (state.discoveryMix === 'explore' ? 'A surprise beyond your usual sound' : state.discoveryMix === 'familiar' ? 'Close to your saved favorites' : 'An open-ended discovery');
  const ordinal = challengeIds.length ? challengeResponses.length + challengeSkippedIds.size + 1 : state.history.length + 1;
  const deezerId = current.source === 'deezer' && /^deezer:(\d{1,20})$/.exec(current.id)?.[1];
  const art = `<div class="cover-fallback"><span>♫</span><small>NO ARTWORK AVAILABLE</small></div>${current.artwork ? `<img class="current-cover-img" src="${urlSafe(current.artwork)}" loading="eager" alt="Artwork for ${html(current.title)}" />` : ''}`;
  return `${challengeRecovery?.skipped ? `<p class="challenge-short-notice">Playing ${challengeIds.length} available ${challengeIds.length===1?'song':'songs'} · ${challengeRecovery.skipped} unavailable in the original shared link.</p>` : ''}<div id="listening-card" class="listening-card ${isBlind ? 'blind-card' : 'known-card'} ${deezerId ? 'deezer-card' : ''}" role="group" aria-label="${isBlind ? 'Blind listening' : `${html(current.title)} by ${html(current.artist)}`}. Swipe left to pass, right to keep.">
    <div id="decision-stamp" class="decision-stamp" aria-hidden="true"></div>
    <div class="card-top"><span class="on-air"><i></i>${isBlind ? 'BLIND CHALLENGE' : 'NOW DISCOVERING'}</span><span class="card-number">${challengeIds.length ? `CHALLENGE ${String(ordinal).padStart(2, '0')} / ${challengeIds.length}` : `DISCOVERY ${String(ordinal).padStart(3, '0')}`}</span></div>
    <div class="record-visual ${isBlind ? '' : 'cover-visual'}">${isBlind ? '<div class="record-halo"></div><div class="vinyl" id="vinyl"><div class="record-sheen"></div></div>' : `<div class="current-cover">${art}</div>`}</div>
    ${isBlind ? '<div class="hidden-caption"><div class="hidden-overline">IDENTITY HIDDEN</div><strong>Who could it be?</strong><span>Listen first. Reveal after your choice.</span></div>' : `<div class="track-identity"><span class="track-source-chip">${html(current.source === 'jellyfin' ? 'YOUR LIBRARY' : current.source.toUpperCase())}</span><h2 title="${html(current.artist)} — ${html(current.title)}">${html(current.artist)} <span class="artist-title-separator">—</span> ${html(current.title)}</h2><p>${html(trackReason)}</p><div class="identity-tags">${current.genre !== 'unknown' ? tag(current.genre) : ''}${current.mood && current.mood !== 'Fresh' ? tag(current.mood) : ''}</div></div>`}
    <div class="waveform" id="waveform" aria-hidden="true">${waveform(current.id)}</div>
    <div class="playback-controls"><button id="stage-play" class="play-button" data-action="play-current" aria-label="Play preview">▶</button><div class="playback-copy">22-second listening preview<small id="audio-status" role="status" aria-live="polite" aria-atomic="true">Press Play once, then swipe through songs</small></div><span class="playback-time" id="audio-time">0:00 / 0:22</span><button id="stop-session" class="stop-session" data-action="stop-session" title="Stop continuous listening" aria-label="Stop continuous listening" hidden>■ Stop</button></div><div class="progress-track" role="presentation"><div class="progress-fill" id="audio-progress"></div></div>
    ${challengeIds.length?'':`<div class="preview-session-tools" role="group" aria-label="Preview navigation"><button type="button" id="preview-mode" class="secondary-button" data-action="toggle-preview-mode" aria-label="Auto-advance previews" aria-pressed="${feed.autoAdvanceEnabled!==false}">Auto-advance: ${feed.autoAdvanceEnabled!==false?'On':'Off'}</button><button type="button" id="previous-unrated" class="secondary-button" data-action="previous-unrated" ${feed.canRevisit?'':'disabled'}>← Previous unrated</button><button type="button" id="next-unrated" class="secondary-button" data-action="next-unrated">Next without rating →</button></div><div class="preview-budget"><label for="preview-budget">Automatic preview limit</label><select id="preview-budget" class="select-input">${PREVIEW_LIMITS.map(n=>`<option value="${n}" ${(feed.previewBudget?.limit||0)===n?'selected':''}>${n?n+' previews':'Unlimited'}</option>`).join('')}</select><p id="preview-budget-status" role="status" aria-live="polite">${html(budgetLabel(feed.previewBudget||previewBudget()))}</p><small>Counts completed automatic clips only, not early ratings, skips or failed previews. Changing the limit starts a new count. Manual Play after stopping starts a new session.</small></div>`}
    <div id="preview-recovery" class="preview-recovery" role="status" aria-live="polite" hidden><p>${previewRecoveryHelp}</p><div class="preview-recovery-actions"><button type="button" class="secondary-button" data-action="retry-preview">Retry Preview</button><button type="button" class="secondary-button" id="preview-skip" data-action="skip-unavailable">Skip Without Voting</button></div></div>
    <div class="preview-volume" role="group" aria-label="Preview volume"><label for="preview-volume"><span aria-hidden="true">♫</span> Volume</label><input id="preview-volume" data-volume-slider type="range" min="0" max="100" step="1" value="${clamp(Number(state.volume ?? 35),0,100)}" aria-label="Adjust music preview volume" /><output for="preview-volume" data-volume-value>${!state.sound ? 'Muted' : `${Math.round(Number(state.volume ?? 35))}%`}</output></div>
    <div class="lyric-panel"><button class="lyric-toggle" data-action="lyrics-toggle" aria-expanded="false" aria-label="Toggle synchronized lyrics">♫ Lyrics <span id="lyric-indicator">Optional</span></button><div id="live-lyrics" class="lyric-display" hidden><div id="lyric-line" role="status" aria-live="off">Loading synchronized lyrics…</div><div class="lyric-align" id="lyric-align" hidden><label for="lyrics-offset">Preview begins at <b id="lyric-offset-value">0:00</b> in the full song</label><input type="range" id="lyrics-offset" min="0" max="300" value="0" step="1" aria-label="Adjust the preview's position within the song" /><small>Adjust to match by ear · excerpt start is not supplied by Deezer</small></div><a href="https://lrclib.net" target="_blank" rel="noopener noreferrer" class="lyric-credit">Lyrics lookup: LRCLIB ↗</a></div></div>
    <div class="decision-row decision-row-in-card" aria-label="Rate this song"><button data-action="pass" title="Pass" aria-label="Pass on this song" class="decision-button decision-pass"><b aria-hidden="true">×</b></button><button data-action="undo" title="Undo last decision" aria-label="Undo last decision" class="decision-button decision-undo" ${state.history.length && !challengeIds.length ? '' : 'disabled'}><b aria-hidden="true">↶</b></button>${challengeIds.length ? '<span class="decision-button decision-blind is-on is-locked" role="note" aria-label="Blind mode is locked for this shared challenge" title="Shared challenges always keep song identities hidden"><b aria-hidden="true">◉</b><small>Locked</small></span>' : `<button type="button" data-action="toggle-blind" title="${state.blind ? 'Turn blind mode off' : 'Turn blind mode on'}" aria-label="Blind mode" aria-pressed="${Boolean(state.blind)}" class="decision-button decision-blind ${state.blind?'is-on':''}"><b aria-hidden="true">◉</b><small>Blind</small></button>`}<button data-action="like" title="Keep" aria-label="Keep this song in my favorites" class="decision-button decision-like"><b aria-hidden="true">♥</b></button></div>
    <div class="player-shortcuts"><span id="continuity-hint">${challengeIds.length ? 'Listen before deciding; failed clips can be skipped without a vote' : 'Play to begin continuous listening'}</span><span>← Pass · → Keep · Space Play · B Blind</span></div>
    ${challengeIds.length ? '<div class="challenge-early-exit"><button type="button" class="secondary-button" data-action="exit-challenge">Leave Challenge</button></div>' : ''}
  </div>`;
}

function renderMissionContext(){
  // Shared challenges have their own goal and must not reveal or advertise
  // ordinary discovery progress inside the challenge's blind experience.
  if(challengeIds.length)return '';
  const selected=activeMission?discoveryMissions(state.history,catalog,{period:missionPeriod}).cards.find(card=>card.id===activeMission):null;
  if(!selected)return `<section class="mission-context" aria-label="Optional discovery goals"><span>Explore at your own pace.</span><button type="button" class="secondary-button" data-action="open-missions">Choose a discovery goal ↗</button></section>`;
  const paused=Boolean(searchQuery)||(selected.id==='wild-card'&&state.discoveryMix!=='explore');
  const message=searchQuery?'Manual search does not count toward this goal.':selected.id==='wild-card'&&state.discoveryMix!=='explore'?'Only Wild Card choices count toward this goal.':selected.complete?'Goal reached. Keep exploring or choose another goal.':selected.detail;
  return `<section class="mission-context" aria-label="Selected discovery goal">
    <div class="mission-context-detail"><strong>${html(selected.title)}</strong><span id="active-mission-status" role="status" aria-live="polite" aria-atomic="true">${selected.progress}/${selected.goal} · ${missionPeriod==='today'?'Today UTC':'Last 7 days UTC'}${paused?' · Not counting this mode':selected.complete?' · Reached':''}</span>
    <progress aria-label="Selected goal progress" max="${selected.goal}" value="${selected.progress}"></progress><small>${html(message)} No preview playback or neutral skip counts.</small></div>
    <div class="mission-context-actions"><button type="button" class="secondary-button" data-action="open-missions">Change goal ↗</button><button type="button" class="secondary-button" data-action="mission-dismiss">Clear goal</button></div>
  </section>`;
}
function renderSessionRecap(){
  if(challengeIds.length)return '';
  const counts=sessionRecapCounts(sessionRecap);
  return `<section id="session-recap" class="panel session-recap" aria-labelledby="session-recap-heading"><h2 id="session-recap-heading">Listening recap.</h2>
    <p class="journal-copy">Optional counters for this tab, from Start or Reset. Counts automatic preview completions, explicit Next, unavailable skips and retained Keep/Pass choices made while enabled (including search). Not listening time or unique songs. Single-preview playback and shared challenges do not count. Clear or reload discards the recap; your saved music is unchanged.</p>
    <div id="session-recap-metrics" class="session-recap-metrics" role="status" aria-live="polite" aria-atomic="true" ${sessionRecap?'':'hidden'}>${[['automatic','Automatic previews'],['next','Next without rating'],['unavailable','Unavailable skips'],['keeps','Retained Keeps'],['passes','Retained Passes']].map(([id,label])=>`<div><strong id="session-recap-${id}">${counts[id]}</strong><span>${label}</span></div>`).join('')}</div>
    <div class="mission-controls"><button type="button" id="session-recap-toggle" class="secondary-button" data-action="session-recap-toggle">${sessionRecap?'Clear and stop recap':'Start recap'}</button><button type="button" id="session-recap-reset" class="secondary-button" data-action="session-recap-reset" ${sessionRecap?'':'hidden'}>Reset recap</button></div>
    </section>`;
}
function renderDiscovery() {
  const taste = computeTaste(state.history, catalog);
  const passport = getPassportProgress(state.history, quizStats);
  const top = taste.genres.filter(([, score]) => score > 0).slice(0, 3);
  const isBlind = Boolean(state.blind || challengeIds.length > 0);
  const firstAction=firstListenAction({hasTrack:Boolean(current),loading:Boolean(feed.loading),error:feed.error});
  const queue=feed.queue||queueStatus({ready:feed.available,loaded:feed.ids?.size??0,loading:feed.loading,hasMore:feed.hasMore,retryAt:feed.retryAt,searching:Boolean(searchQuery),sourceLabel});
  const countCopy = feed.total && state.source === 'jellyfin' ? `${Number(feed.total).toLocaleString()} tracks in your library` : `${catalog.length.toLocaleString()} loaded this session`;
  return `<section><div class="eyebrow">THE LISTENING ROOM ${challengeIds.length ? ' / SHARED CHALLENGE' : '/ DISCOVER'}</div>
    <div class="heading-row streamlined-head"><div><h1>${challengeIds.length ? 'Your Shared Challenge.' : isBlind ? 'Blind Discovery.' : 'Find Your Next Favorite.'}</h1><p class="lead">${challengeIds.length ? 'Hear the shared recordings in order. No spoilers, no account required.' : 'Listen. Swipe. Save. Explore deeper in Tune Lab when you want.'}</p>${challengeIds.length ? '' : '<div class="discovery-invitation"><span>♡ The more different artists you <strong>Keep</strong>, the better AFTERTONE can find your sound.</span><button type="button" data-action="focus-music-search">Search for an Artist ↗</button></div>'}</div></div>
    ${!state.history.length && !challengeIds.length ? `<section class="first-listen-guide" aria-label="How to start discovering music">
      <div class="first-listen-intro"><span class="eyebrow">YOUR FIRST LISTEN</span><strong>Three steps to find your sound.</strong></div>
      <ol><li><b>Choose a Path</b><span>Comfort Zone, New Territory, or Wild Card.</span></li><li><b>Press Play</b><span>Start a short music preview.</span></li><li><b>Keep or Pass</b><span>Guide the next discoveries. You can undo a choice.</span></li></ol>
      <p id="first-listen-playback-mode">${feed.autoAdvanceEnabled!==false?'Continuous listening begins after your first Play.':'Single-preview mode waits for your decision.'} You control the volume and can stop at any time.</p>
      <div class="first-listen-actions">${firstAction.action ? `<button type="button" class="accent-button" data-action="${firstAction.action}">${html(firstAction.label)} →</button>` : `<strong class="first-listen-state">${html(firstAction.label)}</strong>`}<p class="first-listen-action-help">${html(firstAction.help)}</p></div>
    </section>` : ''}
    ${seedInfo.active ? `<div class="discovery-mode-note">♫ ${seedInfo.kind==='artists'?'Your '+seedInfo.artists+' starting artists':'Your '+seedInfo.count+' imported songs'} · ${seedInfo.related ? seedInfo.related+' related artists found' : seedInfo.lookupStatus==='searching' ? 'Finding related artists…' : 'Mixing in chart discoveries'} <button data-action="fresh-discovery" class="secondary-button">Back to fresh</button></div>` : ''}
    ${(feed.error && current) ? `<div class="discovery-mode-note" role="status">${html(feed.error)} <button type="button" class="secondary-button" data-action="load-more" ${feed.loading ? 'disabled' : ''}>${feed.loading ? 'Retrying…' : 'Retry Discovery'}</button></div>` : ''}
    <div class="discovery-paths" aria-label="Choose your discovery path" ${challengeIds.length?'hidden':''}><div class="path-heading"><span class="eyebrow">PICK A PATH</span><span>Change direction whenever you want</span></div><div class="path-options">
      ${[['familiar','◎','Comfort Zone','Saved artists & neighbors'],['balanced','✳','New Territory','Related music + broad hits'],['explore','↗','Wild Card','Unfamiliar genres & voices']].map(([mode,icon,title,sub])=>`<button class="path-option ${state.discoveryMix===mode?'selected':''}" data-path="${mode}" aria-pressed="${state.discoveryMix===mode}"><span>${icon}</span><strong>${title}</strong><small>${sub}</small></button>`).join('')}
    </div><p class="path-explainer" role="status"><strong>${state.discoveryMix==='familiar'?'Comfort Zone':state.discoveryMix==='explore'?'Wild Card':'New Territory'}:</strong> ${html(PATH_DESCRIPTIONS[state.discoveryMix] || PATH_DESCRIPTIONS.balanced)} ${searchQuery ? 'You are searching manually; the path resumes when you clear the search.' : ''}</p></div>
    ${!challengeIds.length&&!searchQuery&&(current||feed.hasMixRecap)?'<section id="daily-mix" aria-labelledby="mix-heading"></section>':''}
    ${renderMissionContext()}
    <div class="discovery-grid"><div>${renderListeningCard()}<div class="compact-queue" data-queue-state="${html(queue.state)}" ${challengeIds.length||feed.dailyActive?'hidden':''}><span class="queue-light" aria-hidden="true"></span><span><b id="queue-count">${queue.ready}</b> songs ahead <small id="queue-refill-status" role="status" aria-live="polite" aria-atomic="true">${html(queue.message)}</small></span><span class="queue-loaded">${html(queue.loadedLabel)}</span>${current&&!challengeIds.length?`<button type="button" id="queue-refill-button" class="secondary-button" data-action="load-more" aria-disabled="${queue.state==='loading'}">Find more songs</button>`:''}</div>${renderSessionRecap()}</div>
    <aside class="right-column" aria-label="Your discovery journey"><div class="panel journey-panel"><div class="panel-heading"><span class="panel-title">Your Journey</span><span class="panel-accent">✳</span></div><div class="journey-metrics"><div><strong>${taste.total}</strong><small>Explored</small></div><div><strong>${taste.liked}</strong><small>Kept</small></div><div><strong>${new Set(state.history.map(item=>item.artist).filter(Boolean)).size}</strong><small>Artists explored</small></div></div><div class="journey-progress"><span>Next Milestone</span><b>${10 - (taste.total % 10)} listens away</b></div><div class="journey-meter"><i style="width:${(taste.total % 10)*10}%"></i></div><p class="journey-caption">Every ten songs is another step into your musical map.</p></div>
    <div class="panel"><div class="panel-heading"><span class="panel-title">Your Sound</span><span style="color:var(--dim);font-size:12px">↗</span></div><button type="button" class="secondary-button profile-link" data-action="open-discovery-profile">Explore your recommendation profile ↗</button>${(()=>{const kept=state.history.filter(h=>h.action==='like'&&h.artist);const counts=new Map();for(const item of kept)counts.set(item.artist,(counts.get(item.artist)||0)+1);const best=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,3);return best.length ? `<div class="favorite-artists">${best.map(([artist,count])=>`<div><strong>${html(artist)}</strong><span>${count} kept</span></div>`).join('')}</div><p class="journey-caption">Based on songs you kept. Genre labels are only used when the catalog supplies them.</p>` : '<p class="empty-micro">Your choices will sketch your sound here.</p>';})()}</div>
    <section class="passport-panel" aria-label="Discovery Passport"><div class="passport-heading"><div><span class="eyebrow">YOUR DISCOVERY PASSPORT</span><strong>Earn your stamps.</strong></div><span class="passport-count" aria-label="${passport.earned} of ${passport.total} stamps earned">${passport.earned} / ${passport.total} ✦</span></div><p class="passport-intro">Tiny listening quests, no streak pressure. Explore on your own schedule.</p><button type="button" class="secondary-button achievement-link" data-action="open-achievements">View all achievements ↗</button>
      <div class="passport-quests">${passport.quests.map(q=>`<article class="passport-quest ${q.completed?'completed':''}"><span class="passport-stamp" aria-hidden="true">${q.completed?'✓':'✧'}</span><div class="passport-quest-body"><strong>${html(q.title)}</strong><p>${html(q.detail)}</p><div class="passport-meter" role="progressbar" aria-label="${html(q.title)} progress" aria-valuenow="${q.progress}" aria-valuemin="0" aria-valuemax="${q.goal}"><i style="width:${100*q.progress/q.goal}%"></i></div></div><span class="passport-progress">${q.progress}/${q.goal}</span></article>`).join('')}</div>
      ${passport.quests.every(q=>q.completed) ? '<p class="passport-unlocked">✦ Passport complete. Your collection tells the story.</p><button class="passport-go" data-view="collection">View Your Collection ↗</button>' : (()=>{const next=passport.quests.find(q=>!q.completed);return `<button class="passport-go" data-action="passport-route" data-route="${next.action}">${html(next.actionLabel)} ↗</button>`;})()}
    </section>

    </section>`;
}

function renderSidebarPreferences() {
  const langNames = [['all','All languages'],['en','English preferred'],['en-strict','English-focused artists'],['es','Spanish'],['fr','French'],['pt','Portuguese'],['de','German'],['it','Italian'],['ja','Japanese'],['ko','Korean'],['zh','Chinese'],['hi','Hindi'],['ar','Arabic'],['ru','Russian']];
  return `<div class="sidebar-filter-head"><span>DISCOVERY SETTINGS</span><div class="sidebar-filter-head-actions"><button class="mobile-filter-close" type="button" data-action="close-mobile-filters" aria-label="Close discovery filters">Done ✓</button><button type="button" data-action="toggle-side-filters" aria-expanded="true" aria-controls="sidebar-filter-body" title="Collapse or expand discovery settings">▾</button></div></div>
  <div class="sidebar-filter-body" id="sidebar-filter-body">
    <form id="music-search-form" class="sidebar-filter-form" role="search"><label for="music-search">FIND MUSIC</label><div class="sidebar-search"><input id="music-search" aria-label="Search tracks and artists" placeholder="Artist or song…" value="${html(searchDraft)}"/><button aria-label="Search music" type="submit">↗</button></div></form>
    ${searchQuery ? `<button type="button" class="side-clear" data-action="clear-search">Clear search ×</button>` : ''}
    <label class="side-field" for="genre-select">GENRE<select id="genre-select" aria-label="Discovery genre">${allGenres.map(g=>`<option value="${html(g)}" ${g===state.genre?'selected':''}>${g==='all'?'All genres':g.charAt(0).toUpperCase()+g.slice(1)}</option>`).join('')}</select></label>
    <label class="side-field" for="language-select">LANGUAGE<select id="language-select" aria-label="Discovery language">${langNames.map(([code,name])=>`<option value="${code}" ${state.language===code?'selected':''}>${name}</option>`).join('')}</select></label>
    <div class="side-divider"></div>
    <span class="sidebar-filter-subtitle">PERSONALIZATION</span>
    <label class="side-field" for="discovery-mix-select">DISCOVERY MIX
      <select id="discovery-mix-select" aria-label="How adventurous should discovery be">
        <option value="balanced" ${(state.discoveryMix || 'balanced')==='balanced'?'selected':''}>Balanced · new music first</option>
        <option value="explore" ${state.discoveryMix==='explore'?'selected':''}>Adventurous · mostly surprises</option>
        <option value="familiar" ${state.discoveryMix==='familiar'?'selected':''}>Closer to my favorites</option>
      </select>
    </label>
    <span class="sidebar-filter-foot">${seedInfo.active ? `${seedInfo.related || 0} related artists found via Deezer. New performers are prioritized.` : 'Choose favorite artists or import a playlist to activate a personalized mix.'}</span>
    <button class="side-playlist" type="button" data-action="open-intro">✦ Choose favorite artists</button>
    <button class="side-playlist side-playlist-outline" type="button" data-action="import-playlist">↥ Import playlist</button>
    ${seedInfo.hasArtists && !seedInfo.active ? '<button class="side-clear" type="button" data-action="use-saved-artists">Use saved favorite artists</button>' : ''}
    ${seedInfo.active ? '<button class="side-clear" type="button" data-action="fresh-discovery">Use fresh discovery</button>' : seedInfo.ready ? '<button class="side-clear" type="button" data-action="use-saved-playlist">Use saved playlist</button>' : ''}
    <span class="sidebar-filter-foot">Fresh discovery starts automatically. Searches are temporary; only your choices influence your taste. Deezer previews stay on the listening card.</span>
  </div>`;
}

function renderQuizLab() {
  const saved = state.favorites.map(lookup).filter(Boolean);
  const quiz = quizSession;
  return `<section class="quiz-lab"><div class="eyebrow">YOUR SPACE / TUNE LAB</div><div class="page-head"><div><h1>Get to Know <em>Your Taste.</em></h1><p class="lead">Optional recognition questions about songs you've kept. No interruptions while discovering.</p></div></div>
  <div class="quiz-lab-intro"><span>♡ ${saved.length} saved songs</span><span>✦ ${quizStats.answered} answered</span><span>◎ ${quizStats.answered ? Math.round(quizStats.correct/quizStats.answered*100)+'%' : '—'} recognition accuracy</span></div>
  ${!saved.length ? `<div class="empty-state"><h2>Save a few songs first.</h2><p>Then come back for recognition challenges and mood check-ins.</p><button class="accent-button" data-view="discover">Start Discovering →</button></div>` : !quiz ? `<div class="quiz-feature"><span class="eyebrow">ON YOUR SCHEDULE</span><h2>Ready for a Quick Round?</h2><p>We’ll select a saved song and ask you a short question. Answer, skip, or return to discovery whenever you want.</p><button class="accent-button" data-action="quiz-start">Start Tune Lab →</button></div>` : (()=>{
    const track = lookup(quiz.id);
    if(!track) return '<div class="empty-state">Song unavailable. <button data-action="quiz-next">Try another</button></div>';
    const correct = quiz.answer !== null;
    const isArtist = quiz.quiz.field === 'artist';
    const answerList = quiz.quiz.options.length>1 ? quiz.quiz.options.map((option,i)=>`<button class="quiz-answer ${correct ? (option===quiz.quiz.correct?'correct':quiz.answer===i?'incorrect':'') : ''}" data-quiz-answer="${i}" ${correct?'disabled':''}>${html(option)}</button>`).join('') : `<p>Not enough distinct answer choices yet. Save more tracks to expand the game.</p>`;
    return `<div class="quiz-feature"><div class="quiz-track"><div class="quiz-track-art">${track.artwork ? `<img src="${urlSafe(track.artwork)}" alt="Cover art" />` : '<span>♫</span>'}</div><div><span class="eyebrow">FROM YOUR FAVORITES</span><h2>${isArtist ? html(track.title) : html(track.artist)}</h2><p>${quiz.quiz.label}</p></div></div><div class="quiz-answers">${answerList}</div>
    ${quiz.saveError&&!correct?'<p class="quiz-feedback" role="status" aria-live="polite">Your answer was not confirmed as saved. Check browser storage, then choose an answer again.</p>':''}
    ${correct ? `<div class="quiz-feedback" id="quiz-feedback" tabindex="-1" role="status" aria-live="polite">${quiz.quiz.options[quiz.answer]===quiz.quiz.correct ? '✓ Correct!' : `The answer was ${html(quiz.quiz.correct)}.`}</div><div class="quiz-moods" role="group" aria-label="What feeling does this song bring?"><span>What feeling does this song bring?</span>${['Bright','Warm','Dreamy','Intense','Reflective','Hopeful'].map(m=>`<button type="button" data-quiz-mood="${m}" class="${quiz.mood===m?'selected':''}" aria-pressed="${quiz.mood===m}">${m}</button>`).join('')}</div>${quiz.moodSaveError?`<p class="quiz-feedback" role="status">${html(quiz.moodSaveError)}</p>`:''}<div class="quiz-bottom"><button class="accent-button" data-action="quiz-next">Next question →</button><button class="secondary-button" data-view="discover">Back to Music</button></div>` : `<div class="quiz-bottom"><button class="secondary-button" data-action="quiz-next">Skip this question</button></div>`}</div>`;
  })()}
  </section>`;
}

function renderCollectionInsights(insights,{genre='all',mood='all'}={}) {
  if(!insights?.saved)return '';
  const group=(kind,label,options,selected)=>options.length?`<div class="collection-insights-group">
    <span>${label}</span><div class="collection-insights-chips" role="group" aria-label="${label}">
      ${options.map(f=>{
        const active=collectionSearchKey(selected)===collectionSearchKey(f.value);
        return `<button type="button" data-action="collection-quick-filter"
          data-filter-kind="${kind}" data-filter-value="${html(f.value)}"
          aria-pressed="${active}" class="collection-insights-chip ${active?'is-selected':''}"
          aria-label="${kind==='genre'?'Filter genre':'Filter mood'}: ${html(f.value)}, ${f.count} saved ${f.count===1?'song':'songs'}">${html(f.value)} <small>${f.count}</small></button>`;
      }).join('')}
    </div></div>`:'';
  return `<section class="collection-insights" aria-label="Your Collection at a glance">
    <div class="collection-insights-head"><strong>YOUR SOUND, AT A GLANCE</strong><span>Based on your full saved library</span></div>
    <div class="collection-insights-metrics">
      <div><strong>${insights.saved}</strong><span>Saved songs</span></div>
      <div><strong>${insights.artists}</strong><span>Artists</span></div>
      <div><strong>${insights.genres}</strong><span>Genres</span></div>
      <div><strong>${insights.moods}</strong><span>Moods</span></div>
    </div>
    ${insights.missing?`<p class="collection-insights-note" role="status">${insights.missing} saved ${insights.missing===1?'song ID lacks':'song IDs lack'} track details in this browser. These IDs remain in your backups, but cannot appear as cards until metadata becomes available.</p>`:''}
    <div class="collection-insights-shortcuts">
      ${group('genre','Explore genres',insights.topGenres,genre)}
      ${group('mood','Explore moods',insights.topMoods,mood)}
    </div>
  </section>`;
}

function renderCollectionRecovery() {
  const recovery=collectionRecovery;
  if(!recovery||(!recovery.missing&&!recovery.message))return '';
  const {missing,recoverable,unsupported,ids,busy,message,retry}=recovery;
  return `<section class="collection-recovery-panel" aria-labelledby="collection-recovery-heading">
    <div><h2 id="collection-recovery-heading">Restore missing song details</h2>
    <p>${missing?missing+' saved '+(missing===1?'song is':'songs are')+' missing durable metadata. Your original favorite IDs are still saved.':'All saved songs have stored details.'}</p>
    ${missing?'<p>Recover up to five exact song IDs at a time. Available local metadata is reused; otherwise only requested Deezer IDs are sent to Deezer. No audio is downloaded.</p>':''}
    ${unsupported?'<p>'+unsupported+' '+(unsupported===1?'identity cannot':'identities cannot')+' be recovered from the current catalog or supported Deezer lookup. Keep a progress backup; nothing is removed.</p>':''}</div>
    <div class="collection-recovery-actions">${recoverable?'<button type="button" class="secondary-button" data-action="recover-collection-metadata" '+(busy?'disabled':'')+'>'+(busy?'Checking…':(retry?'Retry':'Recover')+' '+ids.length+' song '+(ids.length===1?'identity':'identities'))+'</button>':''}
    ${busy?'<button type="button" class="secondary-button" data-action="cancel-collection-recovery">Cancel recovery</button>':''}</div>
    <p id="collection-recovery-status" role="status" aria-live="polite" aria-atomic="true" tabindex="-1">${html(message||'Recovery is optional. No saved song will be removed.')}</p>
  </section>`;
}


function renderSmartPlaylists(){
  const mixes=smartPlaylists(state.favorites,catalog,state.history);
  const selected=mixes.find(p=>p.id===smartPlaylistId)||mixes[0];
  return `<section class="panel smart-playlists" aria-labelledby="smart-playlists-heading"><div class="panel-heading"><div><span class="eyebrow">ALWAYS EVOLVING</span><h2 id="smart-playlists-heading">Smart Mixes.</h2></div><span class="panel-accent" aria-hidden="true">✳</span></div>
  <p class="journal-copy">Automatically organized from your saved songs, actual genre and mood information, and recognition choices. Mixes update as your Collection changes.</p>
  ${selected?`<label for="smart-playlist-select">Choose a mix</label><select class="select-input" id="smart-playlist-select">${mixes.map(p=>`<option value="${html(p.id)}" ${p.id===selected.id?'selected':''}>${html(p.name)} (${p.trackIds.length})</option>`).join('')}</select>
  <div class="smart-mix-detail"><strong>${html(selected.name)}</strong><p>${html(selected.description)} · ${selected.trackIds.length} saved songs</p><div class="saved-playback-controls"><button type="button" class="accent-button" data-action="saved-playback-start" data-kind="smart">Play Mix</button><button type="button" class="secondary-button" data-action="saved-playback-start" data-kind="smart" data-shuffle="true">Shuffle Mix</button></div>
  <ol class="smart-mix-tracks">${selected.trackIds.slice(0,6).map(id=>{const t=lookup(id);return `<li><strong>${html(t?.title||'Saved song')}</strong><span>${html(t?.artist||'')}</span></li>`;}).join('')}</ol>${selected.trackIds.length>6?`<p class="journal-copy">And ${selected.trackIds.length-6} more saved songs.</p>`:''}</div>`:'<p class="empty-micro">Save music to unlock your first Smart Mix.</p>'}</section>`;
}
function renderRediscovery(){
  const model=rediscoveryPlans(state.favorites,catalog,state.history);
  return `<section class="panel rediscovery" aria-labelledby="rediscovery-heading"><div class="panel-heading"><div><span class="eyebrow">FIND IT AGAIN</span><h2 id="rediscovery-heading">Rediscovery.</h2></div><span class="panel-accent" aria-hidden="true">↺</span></div>
    <p class="journal-copy">Replay up to ${REDISCOVERY_LIMIT} saved audio-preview candidates per session using your current Collection and actual choices. This is not a record of when you last listened. Playback begins only when you press Play. These sessions create no new votes or extra tracking.</p>
    <p class="journal-copy">${model.eligible} of ${model.saved} saved recordings have loaded audio-preview candidates. Availability is confirmed only when playing.</p>
    <div class="rediscovery-grid">${model.plans.map(plan=>`<article class="rediscovery-plan"><h3>${html(plan.name)}</h3><p>${html(plan.description)}</p><p class="journal-copy">${plan.ids.length} of ${plan.available} matching candidates</p>
      ${plan.ids.length?`<ol>${plan.ids.slice(0,3).map(id=>{const t=lookup(id);return `<li>${html(t?.title||'Song title unavailable')} · ${html(t?.artist||'Artist unavailable')}</li>`;}).join('')}</ol>`:'<p class="empty-micro">No matching saved previews yet.</p>'}
      <button type="button" class="secondary-button" data-action="saved-playback-start" data-kind="rediscovery" data-rediscovery="${html(plan.id)}" ${plan.ids.length?'':'disabled'}>Play ${html(plan.name)}</button></article>`).join('')}</div>
    </section>`;
}
function renderSavedPlayback(){
  return `<section class="panel saved-playback" aria-label="Saved preview player">
  <h2>Listen to your Collection.</h2><p class="journal-copy">Play short audio previews in saved order or shuffle. Unavailable metadata and video-only entries are excluded. Playback stops on failure or when leaving Collection; it never records votes.</p>
  <div class="saved-playback-controls"><button type="button" class="accent-button" data-action="saved-playback-start" data-kind="collection" ${state.favorites.length?'':'disabled'}>Play Collection</button><button type="button" class="secondary-button" data-action="saved-playback-start" data-kind="collection" data-shuffle="true" ${state.favorites.length?'':'disabled'}>Shuffle Collection</button></div>
  <div id="saved-playback-panel" hidden><strong id="saved-playback-title"></strong><span id="saved-playback-artist"></span><p id="saved-playback-status" role="status" aria-live="polite"></p>
    <div class="saved-playback-meter" aria-hidden="true"><span id="saved-playback-progress"></span></div><span id="saved-playback-time"></span>
    <div class="saved-playback-controls"><button type="button" id="saved-playback-prev" class="secondary-button" data-action="saved-playback-prev">Previous</button><button type="button" id="saved-playback-toggle" class="accent-button" data-action="saved-playback-toggle">Play</button><button type="button" id="saved-playback-next" class="secondary-button" data-action="saved-playback-next">Next</button><button type="button" id="saved-playback-repeat" class="secondary-button" data-action="saved-playback-repeat" aria-pressed="false">Repeat: Off</button><button type="button" class="secondary-button" data-action="saved-playback-stop">Stop</button></div>
    <label class="saved-playback-volume">Volume <input type="range" min="0" max="100" value="${state.volume}" data-volume-slider aria-label="Saved preview volume"><span data-volume-value>${state.volume}%</span></label>
  </div></section>`;
}
function renderPersonalPlaylists(items) {
  const lists=personalPlaylists(state);
  const selected=lists.find(p=>p.id===personalPlaylistId);
  const rows=playlistAvailability(selected,state.favorites,catalog);
  const pages=Math.max(1,Math.ceil(rows.length/20));
  const page=Math.max(1,Math.min(pages,personalPlaylistPage));
  const available=rows.filter(r=>r.available).length;
  const playable=buildSavedQueue(selected?.trackIds||[],state.favorites,catalog).length;
  const bulk=playlistBulkPlan(state,selected,catalog,{query:collectionQuery,sort:collectionSort,genre:collectionGenre,mood:collectionMood});
  return `<section class="panel personal-playlists" aria-labelledby="personal-playlists-heading">
    <div class="panel-heading"><div><span class="eyebrow">MAKE IT YOURS</span><h2 id="personal-playlists-heading">Your Playlists.</h2></div><span class="panel-accent" aria-hidden="true">♫</span></div>
    <p class="journal-copy">Organize saved music without changing your Collection. Choose a playlist, then add songs using the buttons on your saved song cards. Playlists store song references, not audio.</p>
    <form id="personal-playlist-create" class="personal-playlist-form"><label for="personal-playlist-name">New playlist name</label><div><input class="search-input" id="personal-playlist-name" maxlength="60" required placeholder="Late Night, Road Trip…"><button class="accent-button" type="submit" ${lists.length>=MAX_PERSONAL_PLAYLISTS?'disabled':''}>Create Playlist</button></div></form>
    <p class="journal-copy">${lists.length} of ${MAX_PERSONAL_PLAYLISTS} playlists · Up to ${MAX_PLAYLIST_MEMBERS} songs each</p>
    ${lists.length?`<label for="personal-playlist-select">Edit playlist</label><select id="personal-playlist-select" class="select-input"><option value="">Choose a playlist</option>${lists.map(p=>`<option value="${html(p.id)}" ${selected?.id===p.id?'selected':''}>${html(p.name)} (${p.trackIds.length})</option>`).join('')}</select>`:''}
    ${selected?`<div class="personal-playlist-editor">
      <form id="personal-playlist-rename" class="personal-playlist-form"><label for="personal-playlist-rename-name">Playlist name</label><div><input id="personal-playlist-rename-name" class="search-input" maxlength="60" value="${html(selected.name)}" required><button type="submit" class="secondary-button">Rename</button><button type="button" class="secondary-button" data-action="personal-playlist-delete">Delete Playlist</button></div></form>
      <div class="saved-playback-controls"><button type="button" class="accent-button" data-action="saved-playback-start" data-kind="playlist" ${playable?'':'disabled'}>Play Playlist</button><button type="button" class="secondary-button" data-action="saved-playback-start" data-kind="playlist" data-shuffle="true" ${playable?'':'disabled'}>Shuffle Playlist</button><button type="button" class="secondary-button" data-action="personal-playlist-copy" ${lists.length>=MAX_PERSONAL_PLAYLISTS?'disabled':''}>Duplicate</button><button type="button" class="secondary-button" data-action="personal-playlist-export">Export CSV</button></div>
      <div class="playlist-advanced"><div><strong>Add Collection matches</strong><p>${bulk.ids.length} new songs among ${bulk.matching} matches across all pages · ${bulk.remaining} spaces left. ${bulk.ids.length>bulk.remaining?'Narrow your Collection filters before adding.':''}</p><button type="button" class="secondary-button" data-action="personal-playlist-bulk" ${bulk.canAdd?'':'disabled'}>Add ${bulk.ids.length} matching songs</button></div>
      <div><strong>Reorder playlist</strong><p>Sort the entire list, including songs on other pages. Songs missing the chosen metadata stay at the end.</p><div class="playlist-order-actions">${[['title','Title A–Z'],['artist','Artist A–Z'],['reverse','Reverse']].map(([id,label])=>`<button type="button" class="secondary-button" data-action="personal-playlist-reorder" data-order="${id}" ${rows.length<2?'disabled':''}>${label}</button>`).join('')}</div></div></div>
      <p class="journal-copy">${playable} eligible audio previews · availability may vary by provider.</p>
      <p id="personal-playlist-status" role="status" tabindex="-1" data-page="${page}">${available} of ${rows.length} songs available · ${rows.length-available} unavailable</p>
      ${rows.length?`<ol class="personal-playlist-rows" start="${(page-1)*20+1}">${rows.slice((page-1)*20,page*20).map((row,i)=>`<li><div><strong>${html(row.track?.title||'Song details unavailable')}</strong><span>${html(row.track?.artist||row.id)}${row.available?'':row.saved?' · Missing details':' · Not currently saved'}</span></div><div class="personal-playlist-row-actions"><button type="button" class="secondary-button" data-action="personal-playlist-move" data-id="${html(row.id)}" data-direction="-1" aria-label="Move song earlier" ${(page-1)*20+i===0?'disabled':''}>↑</button><button type="button" class="secondary-button" data-action="personal-playlist-move" data-id="${html(row.id)}" data-direction="1" aria-label="Move song later" ${(page-1)*20+i===rows.length-1?'disabled':''}>↓</button><button type="button" class="secondary-button" data-action="personal-playlist-remove" data-id="${html(row.id)}" aria-label="Remove song from playlist">Remove</button></div></li>`).join('')}</ol>`:'<p class="empty-micro">This playlist is empty. Add saved songs below.</p>'}
      ${pages>1?`<div class="personal-playlist-row-actions"><button type="button" class="secondary-button" data-action="personal-playlist-page" data-page="${page-1}" ${page===1?'disabled':''}>Previous</button><span>Page ${page} of ${pages}</span><button type="button" class="secondary-button" data-action="personal-playlist-page" data-page="${page+1}" ${page===pages?'disabled':''}>Next</button></div>`:''}
    </div>`:''}
  </section>`;
}

function renderCollection() {
  const items = state.favorites.map(lookup).filter(Boolean);
  const activePlaylist=personalPlaylists(state).find(p=>p.id===personalPlaylistId);
  const playlistMembers=new Set(activePlaylist?.trackIds||[]);
  const facets=collectionFacets(items,state.history);
  const insights=collectionInsights(items,state.favorites,state.history,facets);
  // A deleted last song may remove a facet. Fall back visibly to "All" rather
  // than silently leaving a hidden filter applied to the remaining library.
  // Keep the chosen filter when removal changes which capitalization is shown.
  const genre=facets.genres.find(f=>collectionSearchKey(f.value)===collectionSearchKey(collectionGenre))?.value||'all';
  const mood=facets.moods.find(f=>collectionSearchKey(f.value)===collectionSearchKey(collectionMood))?.value||'all';
  const filtered=Boolean(collectionQuery.trim() || genre!=='all' || mood!=='all');
  const paged=collectionPageModel(items,state.favorites,{
    query:collectionQuery,sort:collectionSort,page:collectionPage,
    genre,mood,moodById:facets.moodById,
  });
  const pagingControls=(bottom=false)=>paged.pages<=1?'':`<nav class="collection-paging" aria-label="Saved song pages">
    ${bottom?`<span>Page ${paged.page} of ${paged.pages}</span>`
      :`<span id="collection-page-status" tabindex="-1" role="status" aria-live="polite" aria-atomic="true">Songs ${paged.start}–${paged.end} of ${paged.total} · Page ${paged.page} of ${paged.pages}</span>`}
    <div class="collection-paging-actions">
      <button type="button" class="secondary-button" data-action="collection-page" data-page="${paged.page-1}" ${paged.hasPrevious?'':'disabled'} aria-label="Previous saved songs page">← Previous</button>
      ${bottom?'':`<label>Page <select id="collection-page-select" aria-label="Choose saved songs page">${Array.from({length:paged.pages},(_,i)=>`<option value="${i+1}" ${paged.page===i+1?'selected':''}>${i+1} of ${paged.pages}</option>`).join('')}</select></label>`}
      <button type="button" class="secondary-button" data-action="collection-page" data-page="${paged.page+1}" ${paged.hasNext?'':'disabled'} aria-label="Next saved songs page">Next →</button>
    </div>
  </nav>`;
  return `<section><div class="eyebrow">KEEP WHAT MOVES YOU</div><div class="page-head"><div><h1>Your Collection<span style="color:var(--accent)">.</span></h1><p class="lead">No algorithms telling you what to love. Every track here earned its place.</p></div><div class="collection-header-actions"><button class="secondary-button" data-action="export-json" ${items.length ? '' : 'disabled'}>↧ Export Library</button><button class="secondary-button" data-action="backup-progress">↧ Backup Progress</button><button type="button" class="secondary-button" data-action="check-progress" aria-describedby="collection-backup-note">Check Backup</button><input id="progress-check-file" type="file" accept=".json,application/json" aria-label="Choose a backup to check without restoring" hidden /><button class="secondary-button" data-action="restore-progress" aria-describedby="collection-backup-note">↥ Restore Backup</button><input id="progress-backup-file" type="file" accept=".json,application/json" aria-label="Choose an AFTERTONE progress backup" hidden /></div></div>
  <p id="collection-backup-note" class="collection-backup-note">Restore replaces your current progress; download a backup first. Check Backup reviews a local file without restoring it. Backup files are not encrypted. Your data stays in this browser unless you download a copy. Version 2 backups include saved tracks, listening choices, preferences, Music Duels, imported playlist song names and manual lyric timing offsets and personal playlists, but never audio files.</p><p id="progress-backup-status" class="collection-backup-note backup-review-status" role="status" aria-live="polite" aria-atomic="true" hidden></p>
  ${renderCollectionInsights(insights,{genre,mood})}
  ${renderCollectionRecovery()}
  ${renderSavedPlayback()}
  ${renderRediscovery()}
  ${renderSmartPlaylists()}
  ${renderPersonalPlaylists(items)}
  ${removedFavorite && !state.favorites.includes(removedFavorite.id) ? `<div class="collection-removal-notice"><p role="status" aria-live="polite">Removed “${html(removedFavorite.title)}” from Collection.</p><button type="button" class="secondary-button" data-action="undo-remove-favorite">Undo Remove</button></div>` : ''}
  ${items.length ? `<div class="collection-tools">
    <input id="collection-search" class="search-input" type="search" placeholder="Search songs, artists, moods…" aria-label="Search saved music" value="${html(collectionQuery)}" />
    <label class="collection-facet"><span>Genre</span><select class="select-input" id="collection-genre" aria-label="Filter saved songs by genre">
      <option value="all">All genres</option>
      ${facets.genres.map(f=>`<option value="${html(f.value)}" ${genre===f.value?'selected':''}>${html(f.value)} (${f.count})</option>`).join('')}
    </select></label>
    <label class="collection-facet"><span>Mood</span><select class="select-input" id="collection-mood" aria-label="Filter saved songs by mood">
      <option value="all">All moods</option>
      ${facets.moods.map(f=>`<option value="${html(f.value)}" ${mood===f.value?'selected':''}>${html(f.value)} (${f.count})</option>`).join('')}
    </select></label>
    <label class="collection-facet"><span>Sort</span><select class="select-input" id="sort-select" aria-label="Sort collection">
      <option value="recent" ${collectionSort==='recent'?'selected':''}>Recently kept</option>
      <option value="title" ${collectionSort==='title'?'selected':''}>Song title</option>
      <option value="artist" ${collectionSort==='artist'?'selected':''}>Artist</option>
    </select></label>
    ${collectionQuery?'<button type="button" class="secondary-button" data-action="clear-collection-search">Clear Search</button>':''}
    ${genre!=='all'||mood!=='all'?'<button type="button" class="secondary-button" data-action="clear-collection-filters">Clear Filters</button>':''}
    <button class="secondary-button" data-action="export-csv">CSV ↧</button>
  </div>
  ${filtered ? `<p class="collection-match-count" role="status" aria-live="polite" aria-atomic="true">Showing ${paged.total} of ${items.length} saved ${items.length===1?'song':'songs'}.</p>` : ''}
  ${paged.total ? `${paged.pages>1?pagingControls():''}<div class="collection-grid">${paged.visible.map((track) => {
    const [a,b] = shade(track.id); const event = facets.eventById.get(track.id);
    const artistDraft=savedArtistSearchDraft(track.id,[track.id],lookup);
    return `<article class="track-tile"><div class="tile-art" style="--tone-a:${a};--tone-b:${b}">${track.artwork ? `<img loading="lazy" src="${urlSafe(track.artwork)}" alt="" />` : '<span class="art-glyph">◉</span>'}<span class="tile-count">${event?.recognized===true ? 'RECOGNIZED' : event?.recognized===false ? 'NEW TO YOU' : 'SAVED'}</span></div><div class="tile-body"><strong title="${html(track.title)}">${html(track.title)}</strong><p>${html(track.artist)}</p><div class="tag-row">${tag(track.genre)}${tag(facets.moodById.get(track.id) || track.mood)}</div><div class="tile-actions"><button data-preview="${html(track.id)}" aria-label="Listen to ${html(track.title)}">▶ Listen</button><button data-action="remove-favorite" data-id="${html(track.id)}" class="remove-button" aria-label="Remove ${html(track.title)} from collection">×</button></div>${artistDraft&&!challengeIds.length?`<button type="button" class="secondary-button saved-artist-search" data-action="saved-artist-search" data-id="${html(track.id)}" aria-label="Prepare search for ${html(artistDraft)}">Explore artist ↗</button>`:''}${activePlaylist?`<button type="button" class="secondary-button personal-playlist-add" data-action="personal-playlist-toggle" data-id="${html(track.id)}" aria-pressed="${playlistMembers.has(track.id)}" aria-label="${playlistMembers.has(track.id)?'Remove':'Add'} ${html(track.title)} ${playlistMembers.has(track.id)?'from':'to'} ${html(activePlaylist.name)}">${playlistMembers.has(track.id)?'✓ In playlist':'＋ Add to playlist'}</button>`:''}</div></article>`;
  }).join('')}</div>${pagingControls(true)}` : `<div class="empty-state"><h2>No Matches.</h2><p>No saved songs match these search or filter choices. Clear filters to see your collection again.</p><button type="button" class="accent-button" data-action="${genre==='all'&&mood==='all'?'clear-collection-search':'clear-collection-filters'}">Show All Saved Songs</button></div>`}
  <p style="font-size:11px;color:var(--dim);margin-top:22px">${plural(items.length,'saved track')} · Recordings provided by their source hosts. Visit the original source for attribution and licensing.</p>` : `<div class="empty-state"><div class="empty-icon">♡</div><h2>Nothing Saved Yet.</h2><p>Start swiping. The moment a track catches your ear, your collection comes to life.</p><button class="accent-button" data-view="discover">Explore Music →</button></div>`}</section>`;
}

function createMapSvg(taste) {
  const entries = taste.genres.filter(([, score]) => score > 0).slice(0, 7);
  if (!entries.length) {
    return `<div style="display:grid;place-items:center;min-height:290px;text-align:center;color:var(--muted);font-size:13px;line-height:1.7"><div><span style="display:block;font-size:60px;color:var(--accent);margin-bottom:17px">⬡</span>Your sound constellation is waiting.<br>Save a few tracks to light it up.</div></div>`;
  }
  const nodes = entries.map(([genre, value], index) => {
    const angle = index / entries.length * Math.PI * 2 - Math.PI / 2;
    const r = entries.length < 4 ? 108 : 135;
    return { genre, value, x: 250 + Math.cos(angle) * r, y: 205 + Math.sin(angle) * r };
  });
  const highest = Math.max(1, ...entries.map((item) => item[1]));
  return `<svg class="map-visual" viewBox="0 0 500 410" role="img" aria-label="Taste map showing ${html(entries.map(([genre]) => genre).join(', '))}"><circle class="map-ring" cx="250" cy="205" r="66"/><circle class="map-ring" cx="250" cy="205" r="145"/>${nodes.map((node) => `<line class="map-line" x1="250" y1="205" x2="${node.x.toFixed(1)}" y2="${node.y.toFixed(1)}" />`).join('')}<circle class="map-core" cx="250" cy="205" r="36"/><text x="250" y="209" text-anchor="middle" fill="var(--accent)" font-size="21" font-weight="700">✳</text>${nodes.map((node) => `<circle class="map-node ${node.value === highest ? 'strong-node' : ''}" cx="${node.x.toFixed(1)}" cy="${node.y.toFixed(1)}" r="${clamp(14 + node.value / highest * 14, 15, 30)}"/><text class="map-node-title" x="${node.x.toFixed(1)}" y="${(node.y + 47).toFixed(1)}" text-anchor="middle">${html(node.genre)}</text>`).join('')}</svg>`;
}

function renderDiscoveryTrails(){
  const model=discoveryTrails(state.history,catalog);
  return `<section class="panel discovery-trails" aria-labelledby="discovery-trails-heading">
    <div class="panel-heading"><div><span class="eyebrow">YOUR ROUTES THROUGH MUSIC</span><h2 tabindex="-1" id="discovery-trails-heading">Discovery Trails.</h2></div><span class="panel-accent" aria-hidden="true">↗</span></div>
    <p class="journal-copy">Revisit consecutive recorded Keep/Pass choices grouped by discovery path and UTC date. These are not listening sessions or proof that one song caused another recommendation.</p>
    <p id="discovery-trails-status" class="journal-copy">${model.decisions?`Showing ${model.trails.length} of ${model.trailCount} recorded ${model.trailCount===1?'trail':'trails'} · ${model.decisions} retained ${model.decisions===1?'choice':'choices'}.`:'No recorded choices yet. Explore music and Keep or Pass a song to start your first trail.'} ${model.undated?`${model.undated} choices have no reliable date and are shown separately.`:''}</p>
    ${model.trails.map(trail=>`<details class="discovery-trail" data-trail-path="${html(trail.path)}">
      <summary><span><strong>${html(trail.label)}</strong><small>${trail.date?html(trail.date)+' UTC':'Date unavailable'}</small></span><span>${trail.kept} kept · ${trail.passed} passed</span></summary>
      ${trail.omitted?`<p class="journal-copy">Latest ${trail.entries.length} of ${trail.total} choices in this trail; older choices remain in your journal.</p>`:''}
      <ol class="discovery-trail-entries">${trail.entries.map(entry=>`<li><span class="journal-choice ${entry.action==='like'?'is-keep':'is-pass'}">${entry.action==='like'?'Kept':'Passed'}</span><div><strong>${html(entry.title||'Song title unavailable')}</strong><span>${html(entry.artist||'Artist unavailable')}</span></div></li>`).join('')}</ol>
      <button type="button" class="secondary-button trail-journal-link" data-action="trail-journal" data-path="${html(trail.path)}" data-date="${html(trail.date??'undated')}">View all journal choices for this date and path ↗</button>
    </details>`).join('')}
  </section>`;
}

function renderListeningJournal() {
  const journal=listeningJournal(state.history,catalog,{filter:journalFilter,page:journalPage,path:journalPath,query:journalQuery,date:journalDate});
  const {counts,paths,entries,filter,path,query,date,page,pages,start,end,total}=journal;
  return `<section class="panel listening-journal" aria-labelledby="journal-heading"><div class="panel-heading"><div><span class="eyebrow">YOUR LISTENING JOURNAL</span><h2 tabindex="-1" id="journal-heading">Every choice tells a story.</h2></div><span class="panel-accent" aria-hidden="true">✳</span></div>
    <p class="journal-copy">Browse your recorded Keeps and Passes. Previews that ended without a choice are not included.</p>
    <form id="journal-search-form" class="journal-search"><label for="journal-search">Find a listening decision</label><div><input id="journal-search" class="search-input" type="search" maxlength="120" placeholder="Song or artist…" value="${html(query)}"><button type="submit" class="secondary-button">Search</button></div></form>
    ${paths.length?'<div class="journal-paths" role="group" aria-label="Filter by listening path"><button type="button" class="secondary-button" data-action="journal-path" data-path="all" aria-pressed="'+(path==='all')+'"><strong>All paths</strong><span>'+counts.all+' decisions</span></button>'+paths.map(p=>'<button type="button" class="secondary-button" data-action="journal-path" data-path="'+p.id+'" aria-pressed="'+(path===p.id)+'"><strong>'+html(p.label)+'</strong><span>'+p.like+' kept · '+p.pass+' passed</span></button>').join('')+'</div>':''}
    ${filter!=='all'||path!=='all'||query||date!=='all'?'<button type="button" class="secondary-button journal-clear" data-action="journal-clear">Clear journal filters</button>':''}
    ${date!=='all'?`<p class="journal-copy" id="journal-date-scope">Date filter: ${date==='undated'?'Date unavailable':html(date)+' UTC'}. All matching choices for this date and path, including other trails.</p><button type="button" class="secondary-button" data-action="journal-date-clear">Clear date only</button>`:''}
    <p class="journal-copy">Filter counts describe your full recorded history. Dates are shown in UTC.</p>
    <div class="journal-filters" role="group" aria-label="Filter listening decisions">${[['all','All'],['like','Kept'],['pass','Passed']].map(([id,label])=>'<button type="button" class="secondary-button" data-action="journal-filter" data-filter="'+id+'" aria-pressed="'+(filter===id)+'">'+label+' ('+counts[id]+')</button>').join('')}</div>
    <p id="journal-page-status" tabindex="-1" role="status" data-page="${page}">${total?'Showing '+start+'–'+end+' of '+total+' decisions':'No matching decisions yet.'}</p>
    ${entries.length?'<ol class="journal-entries" start="'+start+'">'+entries.map(entry=>'<li><span class="journal-choice '+(entry.action==='like'?'is-keep':'is-pass')+'">'+(entry.action==='like'?'Kept':'Passed')+'</span><div><strong>'+html(entry.title||'Song title unavailable')+'</strong><span>'+html(entry.artist||'Artist unavailable')+'</span></div><div class="journal-meta"><span>'+html(entry.path)+'</span>'+(entry.at?'<time datetime="'+new Date(entry.at).toISOString()+'">'+html(new Date(entry.at).toISOString().split('T')[0])+'</time>':'')+'</div></li>').join('')+'</ol>':'<p class="empty-micro">'+(counts.all?'No decisions match these filters. Clear filters or try another search.':'Your deliberate listening choices will appear here.')+'</p>'}
    ${pages>1?'<div class="journal-pagination"><button type="button" class="secondary-button" data-action="journal-page" data-page="'+(page-1)+'" '+(page<=1?'disabled':'')+'>← Newer</button><span>Page '+page+' of '+pages+'</span><button type="button" class="secondary-button" data-action="journal-page" data-page="'+(page+1)+'" '+(page>=pages?'disabled':'')+'>Older →</button></div>':''}
    </section>`;
}

function renderTasteEvolution(){
  const evolution=tasteEvolution(state.history,catalog,{period:recapPeriod});
  const rate=value=>value===null?'—':value+'%';
  const signed=value=>value>0?'+'+value:String(value);
  const row=(name,window)=>`<tr><th scope="row">${name}<br><small>${html(window.from)} – ${html(window.to)}</small></th><td>${window.total}</td><td>${window.kept}</td><td>${rate(window.keepRate)}</td><td>${window.artists}</td></tr>`;
  return `<section class="recap-activity" aria-labelledby="taste-evolution-heading" data-days="${evolution.days}">
    <h3 tabindex="-1" id="taste-evolution-heading">Taste Evolution</h3>
    <p class="journal-copy">Compare adjacent ${evolution.days}-day periods using recorded choices. Dates use UTC; today is incomplete. All history uses a 30-day comparison.</p>
    <div class="recap-table-scroll"><table class="taste-evolution-table"><thead><tr><th scope="col">Period</th><th scope="col">Decisions</th><th scope="col">Kept</th><th scope="col">Keep rate</th><th scope="col">Artists</th></tr></thead><tbody>${row('Current',evolution.current)}${row('Previous',evolution.previous)}</tbody></table></div>
    <div class="recap-rankings">
      <div class="recap-ranking" aria-labelledby="evolution-artists-heading"><h3 id="evolution-artists-heading">Artist exploration</h3>
        ${evolution.artistOverlap?`<div class="recap-metrics"><div><strong>${evolution.artistOverlap.currentOnly}</strong><span>Current period only</span></div><div><strong>${evolution.artistOverlap.shared}</strong><span>Both periods</span></div><div><strong>${evolution.artistOverlap.previousOnly}</strong><span>Previous period only</span></div></div>`:'<p class="empty-micro">Identify artists in both periods to compare overlap.</p>'}
        <p class="journal-copy">Based on identified artist names in these two periods, not first-ever discoveries or lifetime favorites.</p>
      </div>
      <div class="recap-ranking" aria-labelledby="evolution-genres-heading"><h3 id="evolution-genres-heading">Genre exploration</h3>
        <p class="journal-copy">Genre details available for ${evolution.genreCoverage.current}/${evolution.current.total} current decisions and ${evolution.genreCoverage.previous}/${evolution.previous.total} previous decisions.</p>
        ${evolution.genres.length?`<div class="recap-table-scroll"><table class="evolution-genre-table"><thead><tr><th scope="col">Genre</th><th scope="col">Current kept / choices</th><th scope="col">Previous kept / choices</th></tr></thead><tbody>${evolution.genres.map(g=>`<tr><th scope="row">${html(g.label)}</th><td>${g.currentKept}/${g.current}</td><td>${g.previousKept}/${g.previous}</td></tr>`).join('')}</tbody></table></div><p class="journal-copy">Showing ${evolution.genres.length} of ${evolution.genreCount} identified genres by combined decision count. Zero means no recorded choices in that period.</p>`:'<p class="empty-micro">No identified genres in these periods.</p>'}
      </div>
    </div>
    <p id="taste-evolution-summary" class="journal-copy">${!evolution.comparable?'Record choices in both periods to compare keep rates.':`Keep rate change: ${signed(evolution.keepRateDelta)} percentage points.${evolution.lowSample?' Small sample: treat this as descriptive only.':''}`} ${evolution.undated?evolution.undated+' undated or future-dated decisions excluded. ':''}${evolution.current.unknownArtist+evolution.previous.unknownArtist?evolution.current.unknownArtist+evolution.previous.unknownArtist+' decisions have unidentified artists. ':''}This describes your recorded choices, not listening time or a prediction of your taste.</p>
  </section>`;
}

function renderListeningRecap() {
  const recap=listeningRecap(state.history,catalog,{period:recapPeriod});
  const peak=Math.max(1,...recap.activity.map(day=>day.total));
  const ranking=(label,rows,artists=false)=>`<div class="recap-ranking"><h3>${label}</h3>${rows.length?rows.map(row=>`<div class="recap-rank-row"><div><strong>${html(row.label)}</strong><span>${row.kept} kept · ${row.passed} passed</span></div><div class="recap-rank-meter" aria-hidden="true"><span style="width:${row.total?100*row.kept/row.total:0}%"></span></div>${artists?`<button type="button" class="secondary-button" data-action="recap-artist" data-artist="${html(row.label)}" aria-label="Find decisions for ${html(row.label)}">View</button>`:''}</div>`).join(''):'<p class="empty-micro">Not enough identified music in this period.</p>'}</div>`;
  return `<section class="panel listening-recap" aria-labelledby="recap-heading">
    <div class="panel-heading"><div><span class="eyebrow">YOUR SOUND IN NUMBERS</span><h2 tabindex="-1" id="recap-heading">Listening Recap.</h2></div><span class="panel-accent" aria-hidden="true">↗</span></div>
    <div class="recap-periods" role="group" aria-label="Listening recap period">${[['7','7 days'],['30','30 days'],['all','All history']].map(([id,label])=>`<button type="button" class="secondary-button" data-action="recap-period" data-period="${id}" aria-pressed="${recap.period===id}">${label}</button>`).join('')}</div>
    <p id="recap-status" role="status" aria-live="polite">${recap.total?recap.total+' recorded '+(recap.total===1?'decision':'decisions')+' in this period.':'No recorded decisions in this period.'} ${recap.undated?recap.undated+' decisions have no reliable date and appear only in All history.':''}</p>
    <div class="recap-metrics"><div><strong>${recap.total}</strong><span>Decisions</span></div><div><strong>${recap.kept}</strong><span>Kept</span></div><div><strong>${recap.keepRate===null?'—':recap.keepRate+'%'}</strong><span>Keep rate</span></div><div><strong>${recap.artists}</strong><span>Identified artists</span></div></div>
    <div class="recap-activity"><div><h3>Daily activity</h3><span>Last ${recap.chartDays} calendar days · UTC · ${recap.activeDays} active days</span></div>
    <div class="recap-legend"><span><i></i> Kept</span><span><i></i> Passed</span></div>
    <div class="recap-chart" aria-hidden="true">${recap.activity.map(day=>`<div class="recap-day" title="${day.date}: ${day.kept} kept, ${day.passed} passed"><span class="recap-day-bar" style="height:${100*day.total/peak}%"><i style="flex:${day.passed}"></i><i style="flex:${day.kept}"></i></span></div>`).join('')}</div>
    <div class="recap-axis"><span>${recap.activity[0].date.slice(5)}</span><span>${recap.activity.at(-1).date.slice(5)}</span></div>
    <details class="recap-data"><summary>Daily activity data</summary><div class="recap-table-scroll"><table><thead><tr><th scope="col">UTC date</th><th scope="col">Kept</th><th scope="col">Passed</th></tr></thead><tbody>${recap.activity.map(day=>`<tr><th scope="row">${day.date}</th><td>${day.kept}</td><td>${day.passed}</td></tr>`).join('')}</tbody></table></div></details></div>
    <div class="recap-rankings">${ranking('Artist signals',recap.topArtists,true)}${ranking('Genre signals',recap.topGenres)}</div>
    ${renderTasteEvolution()}
    <p class="journal-copy">Ranked by Keeps, then total decisions. ${recap.unknownArtist?recap.unknownArtist+' decisions lack artist details. ':''}Only deliberate Keep/Pass choices are counted; preview time is not tracked. All history covers the retained local journal, not lifetime activity.</p>
  </section>`;
}

function renderSoundDNA(){
  const dna=soundDNA(state.history,catalog);
  const pct=value=>value===null?'—':value+'%';
  const dimension=(id,label)=>{
    const d=dna.dimensions[id];
    return `<article class="dna-dimension" aria-labelledby="dna-${id}-heading">
      <h3 id="dna-${id}-heading">${label}</h3>
      <div class="dna-metrics"><div><strong>${d.distinct}</strong><span>Identified</span></div><div><strong>${d.distinctKept}</strong><span>With Keeps</span></div><div><strong>${d.repeated}</strong><span>With multiple Keeps</span></div></div>
      <p class="journal-copy">Metadata for ${d.identified}/${dna.total} choices and ${d.kept}/${dna.kept} Keeps.</p>
      ${d.leaders.length?`<p class="journal-copy">Leading label: ${pct(d.concentration)} of identified Keeps.</p><ol class="dna-leaders">${d.leaders.map(row=>`<li><div><strong>${html(row.label)}</strong><span>${row.kept} kept · ${row.passed} passed · ${pct(row.share)} of identified Keeps</span></div><div class="meter" aria-hidden="true"><span style="width:${row.share}%"></span></div></li>`).join('')}</ol><p class="journal-copy">Showing ${d.leaders.length} of ${d.distinctKept} labels with Keeps.</p>`:'<p class="empty-micro">No identified Keeps yet.</p>'}
    </article>`;
  };
  return `<section class="panel sound-dna" aria-labelledby="sound-dna-heading"><div class="panel-heading"><div><span class="eyebrow">YOUR MUSICAL FINGERPRINT</span><h2 tabindex="-1" id="sound-dna-heading">Sound DNA</h2></div><span class="panel-accent" aria-hidden="true">◎</span></div>
    <p class="journal-copy">A descriptive snapshot of your retained choices, not a personality test or a prediction.</p>
    <p id="sound-dna-status" class="journal-copy">${dna.total?`${dna.total} distinct recorded ${dna.total===1?'choice':'choices'}.${dna.smallSample?' Small sample: these patterns are preliminary.':''}`:'No recorded choices yet. Keep or Pass music to build your Sound DNA.'}</p>
    <div class="recap-metrics"><div><strong>${dna.total}</strong><span>Choices</span></div><div><strong>${dna.kept}</strong><span>Kept</span></div><div><strong>${dna.passed}</strong><span>Passed</span></div><div><strong>${pct(dna.keepRate)}</strong><span>Keep rate</span></div></div>
    <div class="dna-grid">${dimension('artists','Artist breadth')}${dimension('genres','Genre breadth')}${dimension('moods','Mood signals')}</div>
    ${dna.routes.length?`<div class="recap-data"><h3>Discovery path breakdown</h3><div class="recap-table-scroll"><table><thead><tr><th scope="col">Path</th><th scope="col">Kept</th><th scope="col">Passed</th></tr></thead><tbody>${dna.routes.map(r=>`<tr><th scope="row">${html(r.label)}</th><td>${r.kept}</td><td>${r.passed}</td></tr>`).join('')}</tbody></table></div></div>`:''}
    <details class="recap-data dna-method"><summary>How these numbers are calculated</summary><p class="journal-copy">Each distinct retained recording contributes its latest Keep or Pass. Historical metadata takes precedence over catalog recovery. Artist and genre labels are normalized; unidentified labels are excluded from the corresponding proportions. Search and shared challenges count as choices but retain separate paths. These unweighted counts are different from the recommendation engine's weighted preference scores. Undo, deletion or restoration can change the snapshot. No listening time, audio analysis or personality is inferred.</p></details>
  </section>`;
}

function renderDiscoveryProfile(){
  const profile=discoveryProfile({history:state.history,catalog,dimension:profileDimension,direction:profileDirection,mode:state.discoveryMix});
  const dimensions=[['artists','Artists'],['genres','Genres'],['moods','Moods']];
  const directions=[['all','All signals'],['positive','More like this'],['negative','Less like this']];
  return `<section class="panel discovery-profile" aria-labelledby="discovery-profile-heading"><div class="panel-heading"><div><span class="eyebrow">YOUR PERSONAL DISCOVERY ENGINE</span><h2 id="discovery-profile-heading" tabindex="-1">Behind Your Recommendations.</h2></div><span class="panel-accent" aria-hidden="true">◎</span></div>
  <p class="journal-copy">Based on ${profile.total} distinct retained Keep/Pass decisions. Recent choices carry more weight; search and shared-challenge choices are discounted. Recognition, skipped previews, and missing metadata do not create preference signals.</p>
  <div class="profile-coverage">${dimensions.map(([id,label])=>`<div><strong>${profile.coverage[id]}/${profile.total}</strong><span>${label} identified</span><div class="passport-meter" role="progressbar" aria-label="${label} metadata coverage" aria-valuemin="0" aria-valuemax="${Math.max(1,profile.total)}" aria-valuenow="${profile.coverage[id]}"><i style="width:${profile.total?100*profile.coverage[id]/profile.total:0}%"></i></div></div>`).join('')}</div>
  <div class="profile-toolbar"><div class="profile-filters" role="group" aria-label="Preference dimension">${dimensions.map(([id,label])=>`<button type="button" class="secondary-button" data-action="profile-dimension" data-value="${id}" aria-pressed="${profile.dimension===id}">${label} (${profile.counts[id]})</button>`).join('')}</div><div class="profile-filters" role="group" aria-label="Preference direction">${directions.map(([id,label])=>`<button type="button" class="secondary-button" data-action="profile-direction" data-value="${id}" aria-pressed="${profile.direction===id}">${label}</button>`).join('')}</div></div>
  <p id="profile-status" role="status" aria-live="polite">${profile.rows.length} of ${profile.matching} ${profile.dimension} signals shown</p>
  <p class="journal-copy">The weighted signal ranges from −100 to +100, not a prediction or percentage chance. Small samples remain close to neutral. Evidence strength reflects the weighted number of choices, not certainty.</p>
  ${profile.rows.length?`<div class="profile-signal-list">${profile.rows.map(r=>{const value=Math.round(r.score*100);return `<article class="profile-signal"><div><strong>${html(r.label)}</strong><small>${r.keeps} kept · ${r.passes} passed · ${r.evidence}</small></div><div class="profile-score"><span>${value>0?'+':''}${value}</span><div class="profile-meter" aria-hidden="true"><i style="left:${value<0?50+value/2:50}%;width:${Math.abs(value)/2}%" class="${value<0?'negative':'positive'}"></i></div><small>${value===0?'Neutral':value>0?'More like this':'Less like this'}</small></div>${profile.dimension==='artists'? `<button type="button" class="secondary-button" data-action="recap-artist" data-artist="${html(r.label)}" aria-label="Find decisions for ${html(r.label)}">Journal ↗</button>`:''}</article>`;}).join('')}</div>`:'<p class="empty-micro">No recorded signals match this view. Keep or Pass songs to build evidence, or change the filter.</p>'}
  <div class="profile-paths"><h3>Choose your next direction.</h3><p class="journal-copy">Path counts exclude manual searches and shared challenges. Switching paths changes discovery, not your history.</p><div class="profile-path-grid">${profile.paths.map(p=>`<article><strong>${html(p.name)}</strong><p>${html(p.detail)}</p><small>${p.total} decisions · ${p.keeps} kept · ${p.passes} passed</small><button type="button" class="secondary-button" data-action="profile-path" data-mode="${p.id}" ${challengeIds.length?'disabled':''}>${p.active?'Continue this path':'Explore this path'} ↗</button></article>`).join('')}</div><p class="journal-copy">${profile.searches} manual search · ${profile.challenges} shared challenge · ${profile.legacy} unspecified-path decisions. ${challengeIds.length?'Finish or exit your shared challenge before switching discovery paths.':''}</p></div>
  </section>`;
}
function renderMissions(){
  const model=discoveryMissions(state.history,catalog,{period:missionPeriod});
  const selected=model.cards.find(card=>card.id===activeMission);
  return `<section class="panel discovery-missions" aria-labelledby="missions-heading">
    <div class="panel-heading"><div><span class="eyebrow">EXPLORE AT YOUR OWN PACE</span><h2 id="missions-heading" tabindex="-1">Discovery Missions.</h2></div><span class="panel-accent" aria-hidden="true">◎</span></div>
    <p class="journal-copy">Choose an optional goal for this tab. Progress uses retained ordinary discovery Keep/Pass choices in the selected UTC calendar window, including choices made before selecting a goal. No rewards, streaks or penalties; Undo or restoring history can reduce progress.</p>
    <div class="mission-controls" role="group" aria-label="Mission period">${[['today','Today (UTC)'],['7','Last 7 days (UTC)']].map(([id,label])=>`<button type="button" class="secondary-button" data-action="mission-period" data-value="${id}" aria-pressed="${model.period===id}">${label}</button>`).join('')}</div>
    <p class="journal-copy">${html(model.from)} – ${html(model.to)} UTC · Today is incomplete. ${model.decisions} eligible choices; ${model.excludedContext} dated non-discovery or unspecified-context choices excluded; ${model.undated} undated or future choices excluded from all windows. Artist details: ${model.decisions-model.unknownArtist}/${model.decisions}; genre details: ${model.decisions-model.unknownGenre}/${model.decisions}.</p>
    <p id="mission-status" role="status" aria-live="polite">${selected?`Selected goal: ${html(selected.title)} · ${selected.progress}/${selected.goal}${selected.complete?' · Reached':''}.`:'No mission selected. Explore freely or choose a goal below.'}</p>
    <div class="mission-controls"><button type="button" class="secondary-button" data-action="mission-select" data-value="none" aria-pressed="${!selected}">No goal</button><button type="button" class="accent-button" data-view="discover">Return to Discovery ↗</button></div>
    <div class="mission-grid">${model.cards.map(card=>`<article class="mission-card" data-mission-id="${card.id}"><h3>${html(card.title)}</h3><p>${html(card.detail)}</p><progress aria-label="${html(card.title)} progress" max="${card.goal}" value="${card.progress}"></progress><span>${card.progress}/${card.goal} · ${card.complete?'Reached':'In progress'}</span><button type="button" class="secondary-button" data-action="mission-select" data-value="${card.id}" aria-pressed="${selected?.id===card.id}">${selected?.id===card.id?'Selected':'Choose goal'}: ${html(card.title)}</button></article>`).join('')}</div>
    </section>`;
}
function renderAchievements(){
  const cabinet=achievementCabinet({state,catalog,quizStats,tournaments});
  const cards=filterAchievements(cabinet,achievementFilter);
  const options=[['all','All'],['earned','Earned'],['in-progress','In progress'],...cabinet.groups.map(g=>[g.id,g.label])];
  return `<section class="panel achievement-cabinet" aria-labelledby="achievement-heading"><div class="panel-heading"><div><span class="eyebrow">YOUR MUSIC JOURNEY</span><h2 id="achievement-heading" tabindex="-1">Achievement Cabinet.</h2></div><span class="panel-accent" aria-hidden="true">✦</span></div>
  <p class="journal-copy">Milestones reflect your current saved music, retained choices, Tune Lab and completed tournaments. No daily streaks or hidden scores. Undo, deletion or restoring an older backup can change progress.</p>
  <div class="achievement-summary"><strong>${cabinet.earned} / ${cabinet.total}</strong><span>milestones reached</span><div class="passport-meter" role="progressbar" aria-label="Overall achievement progress" aria-valuemin="0" aria-valuemax="${cabinet.total}" aria-valuenow="${cabinet.earned}"><i style="width:${100*cabinet.earned/cabinet.total}%"></i></div></div>
  <div class="achievement-groups">${cabinet.groups.map(g=>`<div><strong>${g.earned}/${g.total}</strong><span>${html(g.label)}</span></div>`).join('')}</div>
  ${cabinet.next?`<div class="achievement-next"><div><span class="eyebrow">NEXT MILESTONE</span><strong>${html(cabinet.next.title)}</strong><p>${html(cabinet.next.detail)} · ${cabinet.next.progress}/${cabinet.next.goal}</p></div><button type="button" class="secondary-button" data-view="${cabinet.next.view}">Continue ↗</button></div>`:'<p class="journal-copy">All milestones reached. Keep exploring at your own pace.</p>'}
  <div class="achievement-filters" role="group" aria-label="Filter achievements">${options.map(([id,label])=>`<button type="button" class="secondary-button" data-action="achievement-filter" data-filter="${id}" aria-pressed="${achievementFilter===id}">${html(label)}</button>`).join('')}</div>
  <p id="achievement-status" role="status" aria-live="polite">${cards.length} of ${cabinet.total} milestones shown</p>
  <div class="achievement-grid">${cards.map(c=>`<article class="achievement-card ${c.earned?'is-earned':''}" data-achievement-id="${c.id}"><div class="achievement-card-top"><span aria-hidden="true">${c.earned?'✓':'✧'}</span><small>${c.earned?'Reached':'In progress'}</small></div><strong>${html(c.title)}</strong><p>${html(c.detail)}</p><div class="passport-meter" role="progressbar" aria-label="${html(c.title)} progress" aria-valuemin="0" aria-valuemax="${c.goal}" aria-valuenow="${c.progress}"><i style="width:${100*c.progress/c.goal}%"></i></div><span class="achievement-count">${c.progress}/${c.goal}</span></article>`).join('')}</div>${cards.length?'':'<p class="empty-micro">No milestones match this filter yet.</p>'}</section>`;
}
function tasteReturn(){
  return '<div class="taste-section-return"><button type="button" class="secondary-button" data-action="taste-section" data-target="taste-nav-heading">↑ Back to Taste Map navigation</button></div>';
}
function renderAtlasConnectionHistory(row){
  const comparison=atlasConnectionHistory(state.history,catalog,row.key,{period:atlasHistoryPeriod});
  if(!comparison)return '';
  const {current,previous,change}=comparison;
  const signed=n=>n>0?`+${n}`:String(n);
  const max=Math.max(1,current.total,previous.total);
  const periodCard=(label,w)=>`<div class="atlas-history-window"><h5>${label}</h5><p class="journal-copy">${html(w.from)} – ${html(w.to)} UTC</p><strong>${w.total} ${w.total===1?'choice':'choices'}</strong><div class="atlas-history-bar" aria-hidden="true"><span class="atlas-history-keep" style="width:${100*w.keeps/max}%"></span><span class="atlas-history-pass" style="width:${100*w.passes/max}%"></span></div><p>${w.keeps} Keep · ${w.passes} Pass${w.keepRate===null?'':` · ${w.keepRate}% Keep`}</p><p class="journal-copy">${w.identifiedChoices} of ${w.allChoices} total choices in this window have both labels. This connection: ${w.historyLabels} retained label pairs · ${w.catalogLabels} with catalog fallback.</p>${w.total?'':'<p class="empty-micro">No recorded choices for this connection in this window.</p>'}</div>`;
  return `<section class="atlas-history" aria-labelledby="atlas-history-heading"><h4 id="atlas-history-heading">Connection History</h4><p class="journal-copy">Compare the latest retained decision per song for ${html(row.artist)} ↔ ${html(row.genre)} across adjacent UTC calendar windows. Includes both Keep and Pass regardless of the Atlas browsing filters. Today is incomplete; zero recorded choices does not mean you did not listen.</p>
    <div class="mission-controls" role="group" aria-label="Connection history comparison period">${[['7','7-day comparison'],['30','30-day comparison']].map(([id,label])=>`<button type="button" class="secondary-button" data-action="atlas-history-period" data-value="${id}" aria-pressed="${comparison.days===Number(id)}">${label}</button>`).join('')}</div>
    <div class="atlas-history-grid">${periodCard('Previous window',previous)}${periodCard('Current window',current)}</div>
    <p id="atlas-history-change" role="status" aria-live="polite" aria-atomic="true">Change in recorded choices: ${signed(change.total)} total · ${signed(change.keeps)} Keep · ${signed(change.passes)} Pass.</p>
    <p class="journal-copy">${comparison.pairUndated} choices for this connection have unknown/future dates; ${comparison.pairOutside} are older than both windows. ${comparison.undated} undated or future-dated choices across retained history are excluded from comparison. Counts describe available evidence, not changes in listening time or statistical confidence.</p>
  </section>`;
}
function renderAtlasGraph(model){
  const graph=atlasEvidenceGraph(model,atlasSelectedKey);
  if(!graph.edges.length)return '';
  const label=value=>{const chars=Array.from(value);return html(chars.length>20?chars.slice(0,19).join('')+'…':value);};
  const edgePath=edge=>`M 160 ${edge.y1} C 250 ${edge.y1}, 310 ${edge.y2}, 400 ${edge.y2}`;
  return `<section class="atlas-graph" aria-labelledby="atlas-graph-heading"><h3 id="atlas-graph-heading">Your musical network</h3>
    <p class="journal-copy">Showing ${graph.edges.length} connections representing ${graph.represented} choices${graph.omitted?`; ${graph.omitted} additional connections not drawn`:''}. Line thickness represents choice count; position is not musical similarity. Select a connection below to highlight its line and inspect the evidence.</p>
    <svg class="atlas-network" aria-hidden="true" focusable="false" viewBox="0 0 560 ${graph.height}" xmlns="http://www.w3.org/2000/svg">
      <text class="atlas-network-heading" x="12" y="16">ARTISTS</text><text class="atlas-network-heading" x="548" y="16" text-anchor="end">GENRES</text>
      ${graph.edges.filter(edge=>!edge.selected).map(edge=>`<path class="atlas-edge" d="${edgePath(edge)}" stroke-width="${edge.width}"/>`).join('')}
      ${graph.edges.filter(edge=>edge.selected).map(edge=>`<path class="atlas-edge is-selected" d="${edgePath(edge)}" stroke-width="${edge.width+2}"/>`).join('')}
      ${graph.left.map(node=>`<g><title>${html(node.label)}</title><circle cx="160" cy="${node.y}" r="5"/><text x="148" y="${node.y+4}" text-anchor="end">${label(node.label)}</text></g>`).join('')}
      ${graph.right.map(node=>`<g><title>${html(node.label)}</title><circle cx="400" cy="${node.y}" r="5"/><text x="412" y="${node.y+4}">${label(node.label)}</text></g>`).join('')}
    </svg>
    <div class="atlas-edge-controls" role="group" aria-label="Select a network connection">${graph.edges.map(edge=>`<button type="button" class="secondary-button atlas-edge-choice" data-action="atlas-edge" data-key="${html(edge.key)}" aria-pressed="${edge.selected}" aria-controls="atlas-edge-evidence"><strong>${html(edge.artist)} ↔ ${html(edge.genre)}</strong><span>${edge.total} ${edge.total===1?'choice':'choices'}</span></button>`).join('')}</div>
    <div id="atlas-edge-evidence" class="atlas-edge-evidence" role="region" aria-label="Selected connection evidence" tabindex="-1">${graph.selected?`<h4>${html(graph.selected.artist)} ↔ ${html(graph.selected.genre)}</h4><p>${graph.selected.keeps} Keep · ${graph.selected.passes} Pass. Both labels retained in history: ${graph.selected.historyLabels}; at least one label recovered from loaded catalog: ${graph.selected.catalogLabels}.</p><ul class="atlas-samples">${graph.selected.samples.map(item=>`<li><strong>${item.action==='like'?'Keep':'Pass'}</strong> <span>${html(item.title||'Song details unavailable')}</span></li>`).join('')}</ul>`:'<p class="journal-copy">Select a connection to view its actual listening evidence.</p>'}</div>
    ${graph.selected?renderAtlasConnectionHistory(graph.selected):''}
  </section>`;
}
function renderAtlasBridges(model){
  const {groups,totalGenres}=model.bridges;
  const selected=groups.find(group=>group.key===atlasBridgeKey);
  return `<section class="atlas-bridges" aria-labelledby="atlas-bridges-heading"><h3 id="atlas-bridges-heading">Genre Bridge Explorer</h3>
    <p class="journal-copy">Find artists you have already encountered through a shared observed genre. This is a starting point for further discovery, not a claim that the artists sound alike. Bridges use all matching choices, including connections outside the graph.</p>
    ${groups.length?`<p class="journal-copy">Showing ${groups.length} of ${totalGenres} genres with at least two identified artists, ranked by distinct artist count.</p><div class="atlas-edge-controls" role="group" aria-label="Choose a shared genre">${groups.map(group=>`<button type="button" class="secondary-button atlas-bridge-choice" data-action="atlas-bridge" data-key="${html(group.key)}" aria-pressed="${group===selected}" aria-controls="atlas-bridge-evidence"><strong>${html(group.genre)}</strong><span>${group.artistCount} artists · ${group.total} choices</span></button>`).join('')}</div>
    <div id="atlas-bridge-evidence" class="atlas-edge-evidence" role="region" aria-label="Selected genre bridge" tabindex="-1">${selected?`<h4>${html(selected.genre)} · ${selected.artistCount} artists</h4><p>${selected.keeps} Keep · ${selected.passes} Pass. Showing ${selected.artists.length} of ${selected.artistCount} artists in this genre.</p><ul class="atlas-bridge-artists">${selected.artists.map(row=>{const draft=atlasBridgeSearchDraft(model,selected.key,row.artistKey);return `<li><div><strong>${html(row.artist)}</strong><p>${row.keeps} Keep · ${row.passes} Pass · ${row.historyLabels} choices with both labels retained in history · ${row.catalogLabels} with catalog fallback</p><p class="journal-copy">Recent evidence: ${row.samples.map(item=>html(item.title||'Song details unavailable')).join(' · ')}</p></div>${draft&&!challengeIds.length?`<button type="button" class="secondary-button" data-action="atlas-bridge-search" data-genre="${html(selected.key)}" data-artist="${html(row.artistKey)}" aria-label="Prepare search for ${html(row.artist)}">Prepare search ↗</button><button type="button" class="secondary-button" data-action="atlas-journey-add" data-genre="${html(selected.key)}" data-artist="${html(row.artistKey)}" aria-label="Add ${html(row.artist)} to journey" aria-disabled="${atlasJourney.some(stop=>stop.key===row.artistKey)||atlasJourney.length>=ATLAS_JOURNEY_LIMIT}">${atlasJourney.some(stop=>stop.key===row.artistKey)?'In journey ✓':atlasJourney.length>=ATLAS_JOURNEY_LIMIT?'Journey full':'Add to journey +'}</button>`:''}</li>`;}).join('')}</ul><p class="journal-copy">${challengeIds.length?'Exit your shared challenge before exploring an artist.':'Prepare search opens an editable artist name in Discover. Nothing is searched or played until you submit or choose playback.'}</p>`:'<p class="journal-copy">Choose a genre to compare its observed artists and prepare a search.</p>'}</div>`:'<p class="empty-micro">No shared genres in this selection yet. Record choices involving at least two identified artists in the same genre, or change your filters.</p>'}
  </section>`;
}
function renderAtlasJourney(){
  const blocked=challengeIds.length>0;
  const completed=atlasJourney.filter(stop=>stop.completed===true).length;
  const portable=atlasJourneyExport(atlasJourney);
  return `<section class="atlas-journey" aria-labelledby="atlas-journey-heading"><h3 id="atlas-journey-heading" tabindex="-1">Journey Builder</h3>
    <p class="journal-copy">Build your own ordered route from Genre Bridge Explorer. Stops remember the artist and genre when you added them, even when Atlas filters change. This plan stays in this tab until reload; it is not a listening score or saved playlist.</p>
    <p id="atlas-journey-status" role="status" aria-live="polite" aria-atomic="true">${atlasJourney.length} of ${ATLAS_JOURNEY_LIMIT} stops planned. ${completed} completed.${atlasJourney.length===ATLAS_JOURNEY_LIMIT?' Journey full; remove a stop to add another.':''}</p>
    ${blocked?'<p class="journal-copy">Exit the shared challenge before changing or opening your journey.</p>':''}
    ${atlasJourney.length?`<button type="button" class="secondary-button" data-action="atlas-journey-reset" ${blocked?'disabled':''}>Clear journey</button><p class="journal-copy">Clears only this route. Undo is available until you add a new stop or reload.</p>`:atlasJourneyUndo?.length?`<p class="journal-copy">Journey cleared. Restore your previous ${atlasJourneyUndo.length} stops and completion marks.</p><button type="button" class="secondary-button" data-action="atlas-journey-undo-reset" ${blocked?'disabled':''}>Undo clear journey</button>`:''}
    ${atlasJourney.length?`<ol class="atlas-journey-stops">${atlasJourney.map((stop,i)=>`<li data-journey-key="${html(stop.key)}"><div><strong>${html(stop.artist)}</strong><p class="journal-copy">Added from ${html(stop.genre)} · ${stop.completed?'Completed by you':'Not completed'}</p></div><div class="atlas-journey-actions"><button type="button" class="secondary-button" data-action="atlas-journey-toggle-completed" data-key="${html(stop.key)}" aria-pressed="${stop.completed===true}" aria-label="Completion for ${html(stop.artist)}" ${blocked?'disabled':''}>${stop.completed?'✓ Completed · undo':'Mark completed'}</button><button type="button" class="secondary-button" data-action="atlas-journey-up" data-key="${html(stop.key)}" aria-label="Move ${html(stop.artist)} earlier" ${blocked||i===0?'disabled':''}>↑</button><button type="button" class="secondary-button" data-action="atlas-journey-down" data-key="${html(stop.key)}" aria-label="Move ${html(stop.artist)} later" ${blocked||i===atlasJourney.length-1?'disabled':''}>↓</button><button type="button" class="secondary-button" data-action="atlas-journey-remove" data-key="${html(stop.key)}" aria-label="Remove ${html(stop.artist)} from journey" ${blocked?'disabled':''}>Remove</button><button type="button" class="secondary-button" data-action="atlas-journey-search" data-key="${html(stop.key)}" aria-label="Prepare journey search for ${html(stop.artist)}" ${blocked||!atlasJourneyDraft(atlasJourney,stop.key)?'disabled':''}>Prepare search ↗</button></div></li>`).join('')}</ol><p class="journal-copy">Open any stop to edit its search in Discover. Each search and playback is a separate explicit choice. Mark a stop completed yourself; opening a search never completes it automatically.</p>${portable?`<details class="atlas-journey-export"><summary>Preview portable journey</summary><p class="journal-copy">This local JSON file contains only the ordered artist and genre labels and your completion marks. It is not an AFTERTONE progress backup. Import is not supported yet.</p><pre class="atlas-journey-export-preview">${html(JSON.stringify(portable,null,2))}</pre><button type="button" class="secondary-button" data-action="atlas-journey-export" ${blocked?'disabled':''}>Download journey JSON</button></details>`:'<p class="journal-copy">This journey contains a label that cannot be exported safely.</p>'}`:'<p class="empty-micro">No stops planned. Choose a shared genre and add artists to build your route.</p>'}
  </section>`;
}
function renderAtlasRetrospective(){
  const report=retrospectiveReport||atlasRetrospective({state,catalog,quizStats,tournaments});
  const {scope,choices,coverage,discovery,highlights,lifetimeMilestones}=report;
  const metrics=[['Recorded choices',choices.total],['Keep',choices.keeps],['Pass',choices.passes],['Keep rate',choices.keepRate===null?'—':`${choices.keepRate}%`],['UTC decision days',choices.datedDecisionDays],['Identified artists',discovery.artists],['Identified genres',discovery.genres],['Observed connections',discovery.connections]];
  const rows=(label,items)=>`<div><h5>${label}</h5>${items.length?`<ul>${items.map(row=>`<li><strong>${html(row.label)}</strong> · ${row.keeps} Keep · ${row.passes} Pass</li>`).join('')}</ul>`:'<p class="empty-micro">No recorded Keeps with identified labels.</p>'}</div>`;
  return `<section class="atlas-retrospective" aria-labelledby="atlas-retrospective-heading"><h3 id="atlas-retrospective-heading">Personal Music Retrospective</h3>
    <p class="journal-copy">Your recorded choices, not total listening time. This independent report uses the latest retained Keep or Pass per song. Its default export contains only aggregates; names and lifetime milestones are optional. Nothing is uploaded.</p>
    <div class="mission-controls" role="group" aria-label="Retrospective period">${[['all','All retained choices'],['7','Last 7 days (UTC)'],['30','Last 30 days (UTC)']].map(([id,label])=>`<button type="button" class="secondary-button" data-action="atlas-retrospective-period" data-value="${id}" aria-pressed="${scope.period===id}">${label}</button>`).join('')}</div>
    <p class="journal-copy">${scope.from?`${html(scope.from)} – ${html(scope.to)} UTC · Today is incomplete.`:'All retained dates, including unknown dates.'} ${scope.excludedChoices} excluded by period; ${scope.undatedOrFutureChoices} retained choices have unknown or future dates.</p>
    <div class="atlas-retrospective-metrics">${metrics.map(([label,value])=>`<div><strong>${html(String(value))}</strong><span>${label}</span></div>`).join('')}</div>
    <p id="atlas-retrospective-coverage" role="status" aria-live="polite">${coverage.withBoth} of ${choices.total} choices have both identified labels. ${coverage.withArtist} artist labels · ${coverage.withGenre} genre labels · ${coverage.historyLabels} retained label pairs · ${coverage.catalogLabels} pairs with catalog fallback. ${discovery.keptArtists} artists and ${discovery.keptGenres} genres with a recorded Keep.</p>
    <div class="mission-controls" role="group" aria-label="Optional export content"><button type="button" class="secondary-button" data-action="atlas-retrospective-labels" aria-pressed="${Boolean(highlights)}">Include artist and genre names</button><button type="button" class="secondary-button" data-action="atlas-retrospective-milestones" aria-pressed="${Boolean(lifetimeMilestones)}">Include lifetime milestones</button></div>
    ${highlights?`<div class="atlas-retrospective-highlights"><p class="journal-copy">Up to five identified artists and genres ranked by retained Keeps, not a prediction of taste.</p>${rows('Top artists',highlights.artists)}${rows('Top genres',highlights.genres)}</div>`:''}
    ${lifetimeMilestones?`<div class="atlas-retrospective-highlights"><h4>Lifetime milestone snapshot</h4><p>${lifetimeMilestones.earned} of ${lifetimeMilestones.total} milestones reached. This is current lifetime progress, not limited to the selected dates.</p><ul>${lifetimeMilestones.groups.map(group=>`<li>${html(group.label)}: ${group.earned}/${group.total}</li>`).join('')}</ul></div>`:''}
    ${choices.total===0?'<p class="empty-micro">No recorded choices for this period. Change the date range or make more discoveries.</p>':''}
    <details class="atlas-retrospective-export"><summary>Preview retrospective JSON</summary><p class="journal-copy">Review exactly what will be downloaded. Optional names may reveal your music preferences. This file is not a backup and cannot restore progress.</p><pre class="atlas-journey-export-preview">${html(JSON.stringify(report,null,2))}</pre><button type="button" class="secondary-button" data-action="atlas-retrospective-export">Download retrospective JSON</button></details>
  </section>`;
}
function renderDiscoveryAtlas(){
  const model=discoveryAtlas(state.history,catalog,{period:atlasPeriod,direction:atlasDirection});
  return `<section class="panel discovery-atlas" aria-labelledby="discovery-atlas-heading">
    <div class="panel-heading"><div><span class="eyebrow">FOLLOW YOUR MUSICAL CONNECTIONS</span><h2 id="discovery-atlas-heading" tabindex="-1">Discovery Atlas.</h2></div><span class="panel-accent" aria-hidden="true">✳</span></div>
    <p class="journal-copy">Explore artist–genre connections in your retained Keep and Pass choices. These are observed labels, not proof of similarity between artists or a recommendation score. Known history details take priority over loaded catalog metadata.</p>
    <div class="atlas-filter-grid"><div class="mission-controls" role="group" aria-label="Atlas period">${[['all','All time'],['7','Last 7 days (UTC)'],['30','Last 30 days (UTC)']].map(([id,label])=>`<button type="button" class="secondary-button" data-action="atlas-period" data-value="${id}" aria-pressed="${model.period===id}">${label}</button>`).join('')}</div>
    <div class="mission-controls" role="group" aria-label="Atlas decisions">${[['all','All choices'],['like','Keep only'],['pass','Pass only']].map(([id,label])=>`<button type="button" class="secondary-button" data-action="atlas-direction" data-value="${id}" aria-pressed="${model.direction===id}">${label}</button>`).join('')}</div></div>
    <p class="journal-copy">${model.from?`${html(model.from)} – ${html(model.to)} UTC · Today is incomplete. ${model.outside} choices outside the date window (including undated/future choices).`:'All retained dates, including undated choices.'} ${model.otherDirection} excluded by choice filter. ${model.undated} undated or future-dated choices in retained history.</p>
    <p id="atlas-coverage" role="status" aria-live="polite" aria-atomic="true">${model.withBoth} of ${model.decisions} retained choices have both artist and genre details. Artist coverage: ${model.withArtist}/${model.decisions}; genre coverage: ${model.withGenre}/${model.decisions}. ${model.artists} identified artists · ${model.genres} identified genres.</p>
    ${renderAtlasGraph(model)}
    ${renderAtlasBridges(model)}
    ${renderAtlasJourney()}
    ${renderAtlasRetrospective()}
    ${model.rows.length?`<p class="journal-copy">Showing ${model.rows.length} of ${model.totalPairs} observed connections, ranked by choice count. Expand a connection for up to three recent retained choices.</p><div class="atlas-connections">${model.rows.map(row=>`<details class="atlas-connection" data-key="${html(row.key)}"><summary><strong>${html(row.artist)} <span aria-hidden="true">↔</span> <span class="sr-only"> and </span>${html(row.genre)}</strong><span>${row.total} choices · ${row.keeps} Keep · ${row.passes} Pass</span></summary><div class="atlas-meter" aria-hidden="true"><span style="width:${100*row.keeps/row.total}%"></span></div><ul class="atlas-samples">${row.samples.map(item=>`<li><strong>${item.action==='like'?'Keep':'Pass'}</strong> <span>${html(item.title||'Song details unavailable')}</span></li>`).join('')}</ul></details>`).join('')}</div>`:'<p class="empty-micro">No artist–genre connections yet for this selection. Change filters or make choices on songs with identified artist and genre details to build your atlas.</p>'}
  </section>`;
}
function renderTaste() {
  const taste = computeTaste(state.history, catalog);
  const genres = taste.genres.filter(([, n]) => n > 0);
  const moods = taste.moods.filter(([, n]) => n > 0);
  return `<section><div class="eyebrow">AN EXPERIMENT IN SELF-DISCOVERY</div><div class="page-head"><div><h1>Your Taste, <em>Visualized.</em></h1><p class="lead">A map that grows with your ears, not a personality quiz that ends after five questions.</p></div><button class="secondary-button" data-action="export-json">↧ Export your data</button></div>
  <nav class="panel taste-navigator" aria-labelledby="taste-nav-heading"><h2 tabindex="-1" id="taste-nav-heading">Explore your Taste Map</h2><p class="journal-copy">Jump directly to a section without changing your listening choices or filters.</p><div class="taste-nav-grid">${TASTE_SECTIONS.map(([id,label])=>`<button type="button" class="secondary-button" data-action="taste-section" data-target="${id}" aria-controls="${id}">${label} ↗</button>`).join('')}</div></nav>
  <div class="stat-cards"><div class="stat-card"><strong>${taste.total}</strong><span>Tracks explored</span></div><div class="stat-card"><strong>${taste.liked}</strong><span>Tracks kept</span></div><div class="stat-card"><strong>${quizStats.answered ? `${Math.round(100*quizStats.correct/quizStats.answered)}%` : '—'}</strong><span>Tune Lab accuracy</span></div></div>
  <div class="taste-overview"><div class="panel map-panel"><div class="panel-heading map-head"><div><span class="panel-title">The constellation</span><p style="font-size:11px;color:var(--muted);margin:6px 0 0">Each node is a genre you've connected with. ${taste.identifiedGenres} of ${taste.total} choices have known genre information; unclassified songs still count in your totals.</p></div><span class="panel-accent">✳</span></div>${createMapSvg(taste)}</div>
  <div class="right-column"><div class="panel"><div class="panel-heading"><span class="panel-title">Favorite frequencies</span><span class="panel-accent">≋</span></div>${genres.length ? `<div class="taste-bars">${genres.slice(0, 6).map(([genre, score]) => `<div><div class="bar-label"><strong style="text-transform:capitalize">${html(genre)}</strong><span>${score} pts</span></div><div class="meter"><span style="width:${score / genres[0][1] * 100}%"></span></div></div>`).join('')}</div>` : '<p class="empty-micro">Nothing mapped yet. Let the music find you.</p>'}</div>
  <div class="panel"><div class="panel-heading"><span class="panel-title">Your listening moods</span><span class="panel-accent">♡</span></div>${moods.length ? `<div class="tag-row">${moods.slice(0, 7).map(([mood]) => tag(mood)).join('')}</div>` : '<p class="empty-micro">Mood signals appear when you save tracks.</p>'}</div></div></div>
  ${renderSoundDNA()}
  ${tasteReturn()}
  ${renderDiscoveryProfile()}
  ${tasteReturn()}
  ${renderDiscoveryAtlas()}
  ${tasteReturn()}
  ${renderAchievements()}
  ${tasteReturn()}
  ${renderMissions()}
  ${tasteReturn()}
  ${renderListeningRecap()}
  ${tasteReturn()}
  ${renderDiscoveryTrails()}
  ${tasteReturn()}
  ${renderListeningJournal()}
  ${tasteReturn()}
  <div class="panel" style="margin-top:22px"><div class="panel-heading"><span class="panel-title">How it gets smarter</span><span class="panel-accent">↗</span></div><div class="insight-list"><div class="insight"><strong>Preference isn't recognition</strong><p>Liking a new sound counts just as much as liking a familiar one. Trivia accuracy is tracked separately so obscure artists still get a fair shot.</p></div><div class="insight"><strong>A little unpredictability is a feature</strong><p>Suggestions balance your genre preferences with new styles and avoid repeatedly playing the same artist. You can still steer your session using a genre filter.</p></div><div class="insight"><strong>Your data belongs to you</strong><p>Your likes, passes and guesses stay in local browser storage. Export them whenever you want. There is no user account or analytics collection.</p></div></div></div></section>`;
}

function renderChallenges() {
  const eligible=eligibleChallengeTracks(state.favorites,catalog);
  const chosen=reconcileChallengeDraft(challengeDraft??defaultChallengeDraft(eligible),eligible);
  const byId=new Map(eligible.map(track=>[track.id,track]));
  const matches=challengeLibraryPage(eligible,chosen,challengeFilterQuery,challengePage);
  const candidates=matches.tracks;
  const searchTerm=challengeFilterQuery.trim();
  return `<section><div class="eyebrow">GOOD MUSIC IS BETTER SHARED</div><div class="page-head"><div><h1>Pass the <em>Aux.</em></h1><p class="lead">Create a blind-listening challenge from your favorite recordings. Choose which songs to send and the order your friends will hear them.</p></div></div>
  <div class="challenge-hero"><div><div class="eyebrow">THE FIVE-SONG TEST</div><h2>Think you know my taste?</h2><p>Choose up to five saved songs. Change their order, send a link, and find out who shares your ears.</p><div class="challenge-hero-actions"><button type="button" class="accent-button" data-action="share-challenge" ${chosen.length?'':'disabled'}>↗ Share ${chosen.length || ''}${chosen.length===1?' Song':chosen.length?' Songs':' My Challenge'}</button><button type="button" class="secondary-button" data-action="try-challenge">Try a sample →</button></div><p class="challenge-share-hint">${eligible.length ? `${eligible.length} saved Deezer ${eligible.length===1?'song':'songs'} available. The five most recent start selected; customize your list below. Songs are shared by ID only.` : 'Keep a Deezer song in Discover to create your challenge. No account, private library or listening history is shared.'}</p></div><div class="challenge-badge" aria-hidden="true">✳</div></div>
  <section class="challenge-builder" aria-labelledby="challenge-builder-heading">
    <div class="challenge-builder-header"><div><span class="eyebrow">YOUR MIXTAPE</span><h2 id="challenge-builder-heading">Choose the listening order.</h2><p>${chosen.length} of ${MAX_CHALLENGE_TRACKS} tracks selected · First song at the top</p></div><button type="button" class="secondary-button" data-action="reset-challenge-draft" ${eligible.length?'':'disabled'}>Use Latest Five</button></div>
    ${chosen.length ? `<ol class="challenge-draft-list" aria-label="Chosen challenge songs, in sharing order">
      ${chosen.map((id,index)=>{const track=byId.get(id);return `<li class="challenge-draft-item" data-chosen-id="${html(id)}"><span class="challenge-draft-position">${String(index+1).padStart(2,'0')}</span><div class="challenge-draft-track"><strong>${html(track.title)}</strong><span>${html(track.artist)}</span></div><div class="challenge-draft-controls"><button type="button" class="secondary-button" data-action="move-challenge-up" data-id="${html(id)}" aria-label="Move ${html(track.title)} earlier" ${index===0?'disabled':''}>↑</button><button type="button" class="secondary-button" data-action="move-challenge-down" data-id="${html(id)}" aria-label="Move ${html(track.title)} later" ${index===chosen.length-1?'disabled':''}>↓</button><button type="button" class="secondary-button" data-action="remove-challenge-track" data-id="${html(id)}" aria-label="Remove ${html(track.title)} from challenge">Remove</button></div></li>`;}).join('')}
    </ol>` : '<p class="challenge-builder-empty">No songs selected. Add a saved Deezer song below to begin.</p>'}
    ${eligible.length ? `<div class="challenge-library"><label for="challenge-track-search">Find a saved song</label><input id="challenge-track-search" type="search" class="search-input" autocomplete="off" placeholder="Search saved titles or artists…" value="${html(challengeFilterQuery)}" aria-describedby="challenge-match-count" />
    <p id="challenge-match-count" class="challenge-match-count" role="status" aria-live="polite" aria-atomic="true" tabindex="-1">${matches.total} unselected ${matches.total===1?'song':'songs'} found${matches.total?' · Showing '+matches.start+'–'+matches.end+' of '+matches.total:''}. ${chosen.length===MAX_CHALLENGE_TRACKS?'Remove one to add another.':''}</p>
    ${candidates.length?`<ul id="challenge-library-results" class="challenge-library-list" aria-label="Saved songs available to add">
      ${candidates.map(track=>`<li class="challenge-library-item"><div><strong>${html(track.title)}</strong><span>${html(track.artist)}</span></div><button type="button" class="secondary-button" data-action="add-challenge-track" data-id="${html(track.id)}" aria-label="Add ${html(track.title)} to challenge" ${chosen.length>=MAX_CHALLENGE_TRACKS?'disabled':''}>+ Add</button></li>`).join('')}
    </ul>` : `<p class="challenge-builder-empty">${searchTerm?'No unselected saved recordings match your search.':'All saved recordings are already selected.'}</p>`}
    ${matches.pageCount>1 ? `<nav class="challenge-library-pages" aria-label="Saved song search pages"><button type="button" class="secondary-button" data-action="challenge-previous-page" aria-controls="challenge-library-results" ${matches.page===1?'disabled':''}>← Previous</button><span>Page ${matches.page} of ${matches.pageCount}</span><button type="button" class="secondary-button" data-action="challenge-next-page" aria-controls="challenge-library-results" ${matches.page===matches.pageCount?'disabled':''}>Next →</button></nav>` : ''}
    </div>` : '<p class="challenge-builder-empty">No public Deezer favorites yet. Save songs in Discover, then return here to build your challenge.</p>'}
    <p class="challenge-builder-privacy" role="status" aria-live="polite">Only Deezer track IDs and their order go into the link. ${challengeDraftSaved ? 'Your custom selection is saved for reloads in this tab only.' : challengeDraftCustomized ? 'Your selection is usable now, but this browser did not save it. Refreshing may reset your choices.' : 'Latest saved songs are ready. Custom selections can be saved in this tab.'} Nothing is posted to an account.</p>
  </section>
  <div class="steps-grid"><div class="step-card"><span>01 / CURATE</span><strong>Choose your five.</strong><p>Select your favorite recordings and set their listening order.</p></div><div class="step-card"><span>02 / SEND</span><strong>Share a single link.</strong><p>No sign-in, server database, or account necessary. The link holds just track IDs.</p></div><div class="step-card"><span>03 / COMPARE</span><strong>Let your friends decide.</strong><p>They hear your recordings blind and see how many make their own cut.</p></div></div></section>`;
}


  return { renderDiscovery, renderCollection, renderTaste, renderChallenges, renderSidebarPreferences, renderQuizLab };
}
