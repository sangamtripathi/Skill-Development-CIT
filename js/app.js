(function () {
  'use strict';

  const Parser = window.ThreadBriefParser;
  const Summarizer = window.ThreadBriefSummarizer;
  const Exporters = window.ThreadBriefExporters;
  const Samples = window.ThreadBriefSamples || [];

  const STORAGE_KEYS = {
    theme: 'threadbrief_theme',
    history: 'threadbrief_history_v1',
    apiCfg: 'threadbrief_api_cfg_v1'
  };

  // Application State
  const state = {
    parsed: null,
    summary: null,
    activeSampleId: null,
    depth: 'balanced',
    formatOverride: 'auto',
    activeTab: 'overview',
    searchQuery: '',
    speakerFilter: 'all',
    pinned: new Set(),
    dismissed: new Set(),
    done: new Set(),
    overrides: {}, // { itemId: 'announcement'|'decision'|'action'|'question' }
    expandedCtx: new Set(),
    aiTldr: null
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    try {
      const u = new URL(url);
      if (u.protocol === 'http:' || u.protocol === 'https:') return u.href;
    } catch (e) {}
    return '#';
  }

  function slugify(str) {
    return (str || 'club-summary')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'club-summary';
  }

  function formatShortDateTime(iso) {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) +
        ' · ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      return '';
    }
  }

  // Toast Notifications
  function showToast(message, actionLabel, actionFn) {
    const stack = $('toastStack');
    const el = document.createElement('div');
    el.className = 'toast';
    const span = document.createElement('span');
    span.textContent = message;
    el.appendChild(span);

    if (actionLabel && actionFn) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = actionLabel;
      btn.addEventListener('click', () => {
        actionFn();
        el.remove();
      });
      el.appendChild(btn);
    }

    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, actionFn ? 4800 : 2800);
  }

  // Theme Management
  function initTheme() {
    let theme = localStorage.getItem(STORAGE_KEYS.theme);
    if (!theme) {
      theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    applyTheme(theme);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_KEYS.theme, theme);
    $('iconMoon').classList.toggle('hidden', theme === 'dark');
    $('iconSun').classList.toggle('hidden', theme !== 'dark');
  }

  // Saved History (localStorage)
  function loadHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.history);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveHistoryList(list) {
    try {
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(list.slice(0, 25)));
    } catch (e) {
      showToast('Storage full — could not save brief.');
    }
    updateSavedBadge();
  }

  function updateSavedBadge() {
    const count = loadHistory().length;
    const badge = $('savedCount');
    badge.textContent = String(count);
    badge.classList.toggle('hidden', count === 0);
  }

  function saveCurrentBriefToHistory() {
    if (!state.summary) return;
    const raw = $('chatInput').value.trim();
    if (!raw) return;

    const list = loadHistory();
    const entry = {
      id: 'brief-' + Date.now(),
      clubName: state.summary.meta.clubName,
      savedAt: new Date().toISOString(),
      messageCount: state.summary.meta.messageCount,
      insightCount: state.summary.meta.insightCount,
      depth: state.depth,
      formatOverride: state.formatOverride,
      tldr: state.aiTldr || state.summary.tldr,
      raw,
      done: [...state.done],
      pinned: [...state.pinned],
      dismissed: [...state.dismissed],
      overrides: { ...state.overrides }
    };
    list.unshift(entry);
    saveHistoryList(list);
    showToast(`Saved "${entry.clubName}" to history.`);
  }

  // Render Sample Pills
  function renderSamplePills() {
    const container = $('samplePills');
    container.innerHTML = '';
    Samples.forEach((s) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sample-pill' + (state.activeSampleId === s.id ? ' active' : '');
      btn.textContent = s.name.split(' (')[0];
      btn.title = `${s.name} — ${s.subtitle}`;
      btn.addEventListener('click', () => loadSample(s.id, true));
      container.appendChild(btn);
    });
  }

  function loadSample(id, autoRun) {
    const sample = Samples.find((s) => s.id === id);
    if (!sample) return;
    state.activeSampleId = sample.id;
    state.speakerFilter = 'all';
    state.aiTldr = null;
    resetItemAnnotations();
    $('chatInput').value = sample.raw;
    $('clubNameInput').value = sample.name;
    $('formatSelect').value = 'auto';
    state.formatOverride = 'auto';
    renderSamplePills();
    updateLiveDetection();
    if (autoRun) runSummarize(false);
  }

  function resetItemAnnotations() {
    state.pinned.clear();
    state.dismissed.clear();
    state.done.clear();
    state.overrides = {};
    state.expandedCtx.clear();
  }

  // Live Detection Preview while Typing
  let detectTimer = null;
  function updateLiveDetection() {
    const raw = $('chatInput').value;
    const lines = raw.trim() ? raw.split('\n').length : 0;
    $('charCount').textContent = `${lines} line${lines === 1 ? '' : 's'}`;

    const badge = $('liveDetectBadge');
    if (!raw.trim()) {
      badge.textContent = 'Waiting for chat…';
      return;
    }

    clearTimeout(detectTimer);
    detectTimer = setTimeout(() => {
      const fmt = $('formatSelect').value;
      const preview = Parser.parseChat(raw, fmt);
      badge.textContent = `${preview.formatLabel} · ${preview.messages.length} msgs · ${preview.participants.length} member${preview.participants.length === 1 ? '' : 's'}`;
    }, 120);
  }

  // Core Summarization Execution
  function runSummarize(switchMobile) {
    const raw = $('chatInput').value.trim();
    if (!raw) {
      state.parsed = null;
      state.summary = null;
      $('emptyState').classList.remove('hidden');
      $('summaryContent').classList.add('hidden');
      $('mobileInsightBadge').textContent = '0';
      showToast('Paste a chat thread or pick a sample first.');
      return;
    }

    const fmt = $('formatSelect').value;
    state.formatOverride = fmt;
    const parsed = Parser.parseChat(raw, fmt);

    if (!parsed.messages.length) {
      showToast('No readable messages found — try changing Format.');
      return;
    }

    const clubInput = $('clubNameInput').value.trim();
    if (!clubInput && parsed.inferredTitle) {
      $('clubNameInput').value = parsed.inferredTitle;
    }

    state.parsed = parsed;
    state.summary = Summarizer.summarize(parsed, {
      depth: state.depth,
      clubName: $('clubNameInput').value.trim() || parsed.inferredTitle || 'Club Group Chat',
      speaker: state.speakerFilter
    });

    $('emptyState').classList.add('hidden');
    $('summaryContent').classList.remove('hidden');
    renderSummary();

    if (switchMobile && window.innerWidth <= 900) {
      setMobilePane('output');
    }
  }

  function setMobilePane(pane) {
    const ws = document.querySelector('.workspace');
    ws.setAttribute('data-active-pane', pane);
    document.querySelectorAll('.mobile-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.pane === pane);
    });
  }

  // Filtering Helper
  function matchesSearch(text, extra) {
    const q = state.searchQuery.trim().toLowerCase();
    if (!q) return true;
    const hay = `${text || ''} ${extra || ''}`.toLowerCase();
    return hay.includes(q);
  }

  // Main Render
  function renderSummary() {
    const s = state.summary;
    if (!s) return;

    const active = Exporters.getActiveItems(s, state);
    const filtered = {
      announcements: active.announcements.filter((i) => matchesSearch(i.text, i.sender)),
      decisions: active.decisions.filter((i) => matchesSearch(i.text, i.sender)),
      actions: active.actions.filter((i) => matchesSearch(i.text, `${i.sender} ${i.assignee}`)),
      questions: active.questions.filter((i) => matchesSearch(i.text, i.sender)),
      polls: active.polls.filter((p) => matchesSearch(p.question, p.options.map((o) => o.label).join(' ')))
    };

    const doneCount = active.actions.filter((a) => a._done).length;
    const totalHighlights = active.announcements.length + active.decisions.length + active.actions.length + active.questions.length + active.polls.length;

    // Hero Card
    $('metaFormat').textContent = s.meta.formatLabel;
    $('metaDateSpan').textContent = s.meta.dateSpanText || 'No timestamps detected';
    $('summaryClubTitle').textContent = s.meta.clubName;

    const chip = $('activeSpeakerChip');
    if (state.speakerFilter !== 'all') {
      $('activeSpeakerName').textContent = state.speakerFilter;
      chip.classList.remove('hidden');
    } else {
      chip.classList.add('hidden');
    }

    $('tldrText').textContent = state.aiTldr || s.tldr;
    $('aiGeneratedTag').classList.toggle('hidden', !state.aiTldr);

    // KPIs
    $('kpiMessages').textContent = String(s.meta.messageCount);
    const sysFiltered = s.meta.systemFiltered + s.meta.mediaFiltered;
    $('kpiFiltered').textContent = sysFiltered > 0 ? `${sysFiltered} system/media cut` : 'clean log';
    $('kpiMembers').textContent = String(s.meta.participantCount);
    $('kpiNoise').textContent = `${s.meta.noiseFilteredPct}%`;
    $('noiseBarFill').style.width = `${s.meta.noiseFilteredPct}%`;
    $('kpiHighlights').textContent = String(totalHighlights);
    $('kpiActionDone').textContent = active.actions.length ? `${doneCount}/${active.actions.length} tasks done` : 'no tasks';

    // Tab Counts
    $('cntAnn').textContent = String(filtered.announcements.length);
    $('cntDec').textContent = String(filtered.decisions.length);
    $('cntAct').textContent = String(filtered.actions.length);
    $('cntSch').textContent = String(s.schedule.dates.length + s.schedule.venues.length + s.links.length);
    $('cntQ').textContent = String(filtered.questions.length);
    $('mobileInsightBadge').textContent = String(totalHighlights);

    // Active tab styles
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
    });

    // Render Tab Panels
    const host = $('tabPanels');
    switch (state.activeTab) {
      case 'overview':
        host.innerHTML = renderOverviewHTML(filtered, s);
        break;
      case 'announcements':
        host.innerHTML = renderSingleListHTML('Key Announcements', 'dot-ann', filtered.announcements, 'No announcements matched this filter.');
        break;
      case 'decisions':
        host.innerHTML = renderSingleListHTML('Decisions Made', 'dot-dec', filtered.decisions, 'No decisions detected yet — try switching Summary Depth to Detailed.') +
          (filtered.polls.length ? renderPollsSectionHTML(filtered.polls) : '');
        break;
      case 'actions':
        host.innerHTML = renderActionsTabHTML(filtered.actions, active.actions);
        break;
      case 'schedule':
        host.innerHTML = renderScheduleTabHTML(s);
        break;
      case 'questions':
        host.innerHTML = renderSingleListHTML('Open Questions & Needs Input', 'dot-q', filtered.questions, 'No unresolved questions found — looks like everything was answered!');
        break;
      case 'timeline':
        host.innerHTML = renderTimelineTabHTML(s);
        break;
    }

    bindPanelEvents();
  }

  function renderOverviewHTML(filtered, s) {
    const annBlock = renderSingleListHTML('Key Announcements', 'dot-ann', filtered.announcements.slice(0, 6), 'No key announcements flagged.', 'announcements', filtered.announcements.length);
    const decBlock = renderSingleListHTML('Decisions Made', 'dot-dec', filtered.decisions.slice(0, 6), 'No explicit decisions flagged.', 'decisions', filtered.decisions.length);
    const actBlock = renderSingleListHTML('Action Items', 'dot-act', filtered.actions.slice(0, 6), 'No action items flagged.', 'actions', filtered.actions.length);
    const qBlock = renderSingleListHTML('Open Questions', 'dot-q', filtered.questions.slice(0, 5), 'All questions look resolved.', 'questions', filtered.questions.length);

    let extra = '';
    if (filtered.polls.length) {
      extra += renderPollsSectionHTML(filtered.polls);
    }
    if (s.schedule.dates.length || s.links.length) {
      extra += renderScheduleCompactHTML(s);
    }

    return `
      <div class="overview-grid">
        ${decBlock}
        ${annBlock}
        ${actBlock}
        ${qBlock}
      </div>
      ${extra}
    `;
  }

  function renderSingleListHTML(title, dotClass, items, emptyText, viewMoreTab, totalCount) {
    const moreBtn = (viewMoreTab && totalCount > items.length)
      ? `<button type="button" class="btn btn-sm btn-ghost no-print" data-jump-tab="${viewMoreTab}">View all (${totalCount}) →</button>`
      : '';

    const body = items.length
      ? `<div class="items-list">${items.map(renderInsightCardHTML).join('')}</div>`
      : `<div class="section-empty">${escapeHtml(emptyText)}</div>`;

    return `
      <section class="section-block">
        <div class="section-header">
          <h3 class="section-title"><span class="section-dot ${dotClass}"></span>${escapeHtml(title)}</h3>
          ${moreBtn}
        </div>
        ${body}
      </section>
    `;
  }

  function renderActionsTabHTML(filteredActions, allActiveActions) {
    const total = allActiveActions.length;
    const done = allActiveActions.filter((a) => a._done).length;
    const pct = total ? Math.round((done / total) * 100) : 0;

    const progressHTML = total
      ? `<div class="action-progress-card">
           <span class="muted-sm"><strong>${done} of ${total}</strong> tasks completed (${pct}%)</span>
           <div class="noise-bar"><div class="noise-fill" style="width:${pct}%"></div></div>
           ${done > 0 ? `<button type="button" class="btn btn-sm btn-ghost no-print" id="btnResetTasks">Reset</button>` : ''}
         </div>`
      : '';

    return progressHTML + renderSingleListHTML('Action Items & Owners', 'dot-act', filteredActions, 'No action items found.');
  }

  function renderInsightCardHTML(item) {
    const isAction = item.category === 'action';
    const isPinned = !!item._pinned;
    const isDone = !!item._done;
    const ctxOpen = state.expandedCtx.has(item.id);

    const tags = [];
    if (isAction && item.assignee) {
      tags.push(`<span class="tag tag-act">Owner: ${escapeHtml(item.assignee)}</span>`);
    }
    if (item.category === 'decision' && item.supportCount >= 1) {
      tags.push(`<span class="tag tag-dec">${item.supportCount + 1} aligned</span>`);
    }
    if (item.priority === 'high' && item.category !== 'question') {
      tags.push(`<span class="tag tag-ann">Priority</span>`);
    }
    (item.tags || []).slice(0, 2).forEach((t) => {
      tags.push(`<span class="tag tag-neutral">${escapeHtml(t)}</span>`);
    });

    const ctxHTML = ctxOpen ? renderInlineContextHTML(item.messageId) : '';

    return `
      <article class="insight-card cat-${escapeHtml(item.category)} ${isPinned ? 'is-pinned' : ''} ${isDone ? 'is-done' : ''}" data-item-id="${escapeHtml(item.id)}">
        <div class="insight-top">
          <div class="insight-main">
            ${isAction ? `<input type="checkbox" class="task-check" data-action-toggle="${escapeHtml(item.id)}" ${isDone ? 'checked' : ''} aria-label="Mark task complete" />` : ''}
            <div class="insight-body">
              <p class="insight-text">${escapeHtml(item.text)}</p>
            </div>
          </div>

          <div class="item-tools no-print">
            <select class="reclass-select" data-reclass="${escapeHtml(item.id)}" aria-label="Change category" title="Move to category">
              <option value="announcement" ${item.category === 'announcement' ? 'selected' : ''}>Announce</option>
              <option value="decision" ${item.category === 'decision' ? 'selected' : ''}>Decision</option>
              <option value="action" ${item.category === 'action' ? 'selected' : ''}>Action</option>
              <option value="question" ${item.category === 'question' ? 'selected' : ''}>Question</option>
            </select>
            <button type="button" class="tool-btn ${isPinned ? 'active' : ''}" data-pin="${escapeHtml(item.id)}" title="${isPinned ? 'Unpin' : 'Pin to top'}" aria-label="Pin item">
              <svg viewBox="0 0 24 24" fill="${isPinned ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
            </button>
            <button type="button" class="tool-btn ${ctxOpen ? 'active' : ''}" data-ctx="${escapeHtml(item.id)}" title="Show surrounding chat context" aria-label="Show source context">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            </button>
            <button type="button" class="tool-btn" data-dismiss="${escapeHtml(item.id)}" title="Dismiss item" aria-label="Dismiss item">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
        </div>

        <div class="insight-meta">
          <span class="meta-author" data-filter-speaker="${escapeHtml(item.sender)}" title="Filter summary by ${escapeHtml(item.sender)}">${escapeHtml(item.sender)}</span>
          ${item.timeStr ? `<span>· ${escapeHtml(item.timeStr)}</span>` : ''}
          ${tags.join('')}
          <button type="button" class="btn btn-sm btn-ghost no-print" style="height:22px;padding:0 6px;font-size:11px;margin-left:auto;" data-jump-msg="${item.messageId}">Open in thread</button>
        </div>
        ${ctxHTML}
      </article>
    `;
  }

  function renderInlineContextHTML(messageId) {
    const s = state.summary;
    if (!s) return '';
    const idx = s.indexById.get(messageId);
    if (idx === undefined) return '';
    const start = Math.max(0, idx - 1);
    const end = Math.min(s.allMessages.length, idx + 3);
    const lines = [];
    for (let i = start; i < end; i++) {
      const m = s.allMessages[i];
      const isTarget = m.id === messageId;
      lines.push(`
        <div class="ctx-line ${isTarget ? 'ctx-target' : ''}">
          <span class="ctx-sender">${escapeHtml(m.sender)}:</span>
          <span>${escapeHtml(m.text)}</span>
          ${m.timeStr ? `<span class="ctx-time">${escapeHtml(m.timeStr)}</span>` : ''}
        </div>
      `);
    }
    return `<div class="context-box">${lines.join('')}</div>`;
  }

  function renderPollsSectionHTML(polls) {
    const cards = polls.map((poll) => {
      const maxVotes = Math.max(1, ...poll.options.map((o) => o.votes));
      const opts = poll.options.map((o) => {
        const pct = poll.totalVotes ? Math.round((o.votes / poll.totalVotes) * 100) : 0;
        const barW = Math.round((o.votes / maxVotes) * 100);
        const isWin = poll.winner === o.label;
        return `
          <div class="poll-opt ${isWin ? 'is-winner' : ''}">
            <div class="poll-opt-fill" style="width:${barW}%"></div>
            <span class="poll-opt-label">${escapeHtml(o.label)} ${isWin ? '<span class="tag tag-violet">Leading</span>' : ''}</span>
            <span class="poll-opt-votes">${o.votes} (${pct}%)</span>
          </div>
        `;
      }).join('');

      return `
        <div class="poll-card">
          <div class="info-card-head">
            <h4 class="poll-q">${escapeHtml(poll.question)}</h4>
            <span class="tag tag-neutral">${poll.totalVotes} vote${poll.totalVotes === 1 ? '' : 's'}</span>
          </div>
          <div class="poll-opts">${opts}</div>
          <span class="muted-xs">Posted by ${escapeHtml(poll.sender)}${poll.timeStr ? ` · ${escapeHtml(poll.timeStr)}` : ''}</span>
        </div>
      `;
    }).join('');

    return `
      <section class="section-block">
        <div class="section-header">
          <h3 class="section-title"><span class="section-dot dot-poll"></span>Polls &amp; Votes</h3>
        </div>
        <div class="items-list">${cards}</div>
      </section>
    `;
  }

  function renderScheduleCompactHTML(s) {
    const dateChips = s.schedule.dates.slice(0, 6).map((d) =>
      `<span class="tag tag-sch">${escapeHtml(d.value)}${d.time ? ` · ${escapeHtml(d.time)}` : ''}</span>`
    ).join('');
    const venueChips = s.schedule.venues.slice(0, 4).map((v) =>
      `<span class="tag tag-neutral">📍 ${escapeHtml(v.value)}</span>`
    ).join('');
    const moneyChips = s.schedule.money.slice(0, 4).map((m) =>
      `<span class="tag tag-dec">${escapeHtml(m.value)}</span>`
    ).join('');

    return `
      <section class="section-block">
        <div class="section-header">
          <h3 class="section-title"><span class="section-dot dot-sch"></span>Extracted Dates, Venues &amp; Costs</h3>
          <button type="button" class="btn btn-sm btn-ghost no-print" data-jump-tab="schedule">See details →</button>
        </div>
        <div class="info-card">
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${dateChips}${venueChips}${moneyChips}
          </div>
          ${s.links.length ? `<p style="margin-top:6px;"><strong>${s.links.length} link${s.links.length === 1 ? '' : 's'} shared</strong> — open Dates &amp; Links tab to view all.</p>` : ''}
        </div>
      </section>
    `;
  }

  function renderScheduleTabHTML(s) {
    const dates = s.schedule.dates.filter((d) => matchesSearch(d.value, d.context));
    const venues = s.schedule.venues.filter((v) => matchesSearch(v.value, v.context));
    const money = s.schedule.money.filter((m) => matchesSearch(m.value, m.context));
    const links = s.links.filter((l) => matchesSearch(l.url, `${l.context} ${l.sender}`));

    const datesHTML = dates.length
      ? dates.map((d) => `
          <div class="info-card">
            <div class="info-card-head">
              <span class="tag tag-sch">${escapeHtml(d.value)}${d.time ? ` · ${escapeHtml(d.time)}` : ''}</span>
              <span class="muted-xs">${escapeHtml(d.sender)}</span>
            </div>
            <p>${escapeHtml(d.context)}</p>
          </div>`).join('')
      : `<div class="section-empty">No dates extracted.</div>`;

    const venuesHTML = venues.length
      ? venues.map((v) => `
          <div class="info-card">
            <div class="info-card-head">
              <strong>${escapeHtml(v.value)}</strong>
              <span class="muted-xs">${escapeHtml(v.sender)}</span>
            </div>
            <p>${escapeHtml(v.context)}</p>
          </div>`).join('')
      : `<div class="section-empty">No venues extracted.</div>`;

    const moneyHTML = money.length
      ? `<section class="section-block">
           <h3 class="section-title"><span class="section-dot dot-dec"></span>Budget &amp; Costs Mentioned</h3>
           <div class="overview-grid">
             ${money.map((m) => `
               <div class="info-card">
                 <div class="info-card-head">
                   <span class="tag tag-dec">${escapeHtml(m.value)}</span>
                   <span class="muted-xs">${escapeHtml(m.sender)}</span>
                 </div>
                 <p>${escapeHtml(m.context)}</p>
               </div>`).join('')}
           </div>
         </section>`
      : '';

    const linksHTML = links.length
      ? links.map((l) => `
          <div class="info-card">
            <a class="link-url" href="${escapeHtml(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(l.url)}</a>
            <p>${escapeHtml(l.context)} · <em>${escapeHtml(l.sender)}</em></p>
          </div>`).join('')
      : `<div class="section-empty">No URLs found in this thread.</div>`;

    return `
      <div class="overview-grid">
        <section class="section-block">
          <h3 class="section-title"><span class="section-dot dot-sch"></span>Dates &amp; Times (${dates.length})</h3>
          <div class="items-list">${datesHTML}</div>
        </section>
        <section class="section-block">
          <h3 class="section-title"><span class="section-dot dot-ann"></span>Venues &amp; Platforms (${venues.length})</h3>
          <div class="items-list">${venuesHTML}</div>
        </section>
      </div>
      ${moneyHTML}
      <section class="section-block">
        <h3 class="section-title"><span class="section-dot dot-act"></span>Links &amp; Resources (${links.length})</h3>
        <div class="items-list">${linksHTML}</div>
      </section>
    `;
  }

  function renderTimelineTabHTML(s) {
    const maxMsgs = Math.max(1, ...s.speakerStats.map((sp) => sp.messages));

    const speakersHTML = s.speakerStats.map((sp) => {
      const w = Math.round((sp.messages / maxMsgs) * 100);
      const isActive = state.speakerFilter === sp.name;
      const details = [];
      if (sp.decisions) details.push(`${sp.decisions} dec`);
      if (sp.actionsAssigned) details.push(`${sp.actionsAssigned} task${sp.actionsAssigned === 1 ? '' : 's'}`);
      return `
        <div class="speaker-row ${isActive ? 'active' : ''}" data-filter-speaker="${escapeHtml(sp.name)}" title="Click to filter summary by ${escapeHtml(sp.name)}">
          <span class="speaker-name">${escapeHtml(sp.name)}</span>
          <div class="speaker-bar-track"><div class="speaker-bar-fill" style="width:${w}%"></div></div>
          <span class="speaker-stats">${sp.messages} msg${details.length ? ` · ${details.join(', ')}` : ''}</span>
        </div>
      `;
    }).join('');

    const topicsHTML = s.topics.map((t) => `
      <div class="topic-card">
        <div class="topic-num">${t.index}</div>
        <div class="topic-body">
          <div class="info-card-head">
            <h4 class="topic-title">${escapeHtml(t.title)}</h4>
            <span class="muted-xs">${escapeHtml(t.timeRange || t.dateStr || '')}</span>
          </div>
          <p class="topic-preview">${escapeHtml(t.preview)}</p>
          <div class="insight-meta">
            <span class="tag tag-neutral">${t.messageCount} msgs</span>
            <span>${escapeHtml(t.speakers.slice(0, 4).join(', '))}${t.speakers.length > 4 ? ` +${t.speakers.length - 4}` : ''}</span>
          </div>
        </div>
      </div>
    `).join('');

    return `
      <section class="section-block">
        <div class="section-header">
          <h3 class="section-title"><span class="section-dot dot-dec"></span>Member Activity <span class="muted-xs">(click a member to filter)</span></h3>
        </div>
        <div class="speaker-list">${speakersHTML}</div>
      </section>
      <section class="section-block">
        <h3 class="section-title"><span class="section-dot dot-act"></span>Conversation Chapters (${s.topics.length})</h3>
        <div class="items-list">${topicsHTML}</div>
      </section>
    `;
  }

  // Bind dynamic events inside tab panels
  function bindPanelEvents() {
    const host = $('tabPanels');

    host.querySelectorAll('[data-jump-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeTab = btn.dataset.jumpTab;
        renderSummary();
      });
    });

    host.querySelectorAll('[data-pin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.pin;
        if (state.pinned.has(id)) state.pinned.delete(id);
        else state.pinned.add(id);
        renderSummary();
      });
    });

    host.querySelectorAll('[data-ctx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.ctx;
        if (state.expandedCtx.has(id)) state.expandedCtx.delete(id);
        else state.expandedCtx.add(id);
        renderSummary();
      });
    });

    host.querySelectorAll('[data-dismiss]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.dismiss;
        state.dismissed.add(id);
        renderSummary();
        showToast('Item dismissed from summary.', 'Undo', () => {
          state.dismissed.delete(id);
          renderSummary();
        });
      });
    });

    host.querySelectorAll('[data-reclass]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const id = sel.dataset.reclass;
        state.overrides[id] = sel.value;
        renderSummary();
        showToast(`Moved item to ${sel.value.charAt(0).toUpperCase() + sel.value.slice(1)}s.`);
      });
    });

    host.querySelectorAll('[data-action-toggle]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const id = chk.dataset.actionToggle;
        if (chk.checked) state.done.add(id);
        else state.done.delete(id);
        renderSummary();
      });
    });

    host.querySelectorAll('[data-filter-speaker]').forEach((el) => {
      el.addEventListener('click', () => {
        const sp = el.dataset.filterSpeaker;
        state.speakerFilter = (state.speakerFilter === sp) ? 'all' : sp;
        runSummarize(false);
      });
    });

    host.querySelectorAll('[data-jump-msg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openTranscriptDrawer(parseInt(btn.dataset.jumpMsg, 10));
      });
    });

    const resetTasksBtn = $('btnResetTasks');
    if (resetTasksBtn) {
      resetTasksBtn.addEventListener('click', () => {
        state.done.clear();
        renderSummary();
      });
    }
  }

  // Transcript Drawer
  function openTranscriptDrawer(highlightMsgId) {
    if (!state.parsed) {
      showToast('Summarize a chat thread first to view its transcript.');
      return;
    }
    $('transcriptBackdrop').classList.remove('hidden');
    $('transcriptDrawer').classList.remove('hidden');
    $('transcriptMeta').textContent = `${state.parsed.messages.length} cleaned messages · ${state.parsed.systemEvents.length} system events removed`;
    renderTranscriptList('', highlightMsgId);

    if (highlightMsgId) {
      requestAnimationFrame(() => {
        const target = $('transcriptBody').querySelector(`[data-msg-id="${highlightMsgId}"]`);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  }

  function renderTranscriptList(query, highlightMsgId) {
    const q = (query || '').trim().toLowerCase();
    const msgs = state.parsed.messages.filter((m) =>
      !q || m.text.toLowerCase().includes(q) || m.sender.toLowerCase().includes(q)
    );
    const body = $('transcriptBody');
    if (!msgs.length) {
      body.innerHTML = `<div class="section-empty">No messages match "${escapeHtml(q)}".</div>`;
      return;
    }
    body.innerHTML = msgs.map((m) => `
      <div class="msg-bubble ${highlightMsgId === m.id ? 'highlight' : ''}" data-msg-id="${m.id}">
        <div class="msg-bubble-head">
          <strong>${escapeHtml(m.sender)}</strong>
          <span>${escapeHtml((m.dateStr ? m.dateStr + ' ' : '') + m.timeStr)}</span>
        </div>
        <p>${escapeHtml(m.text)}</p>
      </div>
    `).join('');
  }

  function closeDrawers() {
    $('transcriptBackdrop').classList.add('hidden');
    $('transcriptDrawer').classList.add('hidden');
    $('historyBackdrop').classList.add('hidden');
    $('historyDrawer').classList.add('hidden');
  }

  // History Drawer
  function openHistoryDrawer() {
    $('historyBackdrop').classList.remove('hidden');
    $('historyDrawer').classList.remove('hidden');
    renderHistoryList();
  }

  function renderHistoryList() {
    const list = loadHistory();
    const body = $('historyBody');
    if (!list.length) {
      body.innerHTML = `<div class="section-empty">No saved briefs yet. Click <strong>Export → Save to History</strong> on any summary to store it here.</div>`;
      return;
    }

    body.innerHTML = list.map((item) => `
      <div class="history-item">
        <div class="history-item-top">
          <div>
            <h4>${escapeHtml(item.clubName)}</h4>
            <span class="muted-xs">${escapeHtml(formatShortDateTime(item.savedAt))} · ${item.messageCount} msgs · ${item.insightCount} highlights</span>
          </div>
          <span class="tag tag-neutral">${escapeHtml(item.depth)}</span>
        </div>
        <p>${escapeHtml(Summarizer.cleanSnippet(item.tldr, 120))}</p>
        <div class="history-actions">
          <button type="button" class="btn btn-sm btn-emerald" data-restore-id="${escapeHtml(item.id)}">Restore</button>
          <button type="button" class="btn btn-sm btn-ghost" data-delete-id="${escapeHtml(item.id)}">Delete</button>
        </div>
      </div>
    `).join('');

    body.querySelectorAll('[data-restore-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const entry = loadHistory().find((x) => x.id === btn.dataset.restoreId);
        if (!entry) return;
        state.activeSampleId = null;
        state.speakerFilter = 'all';
        state.aiTldr = null;
        state.depth = entry.depth || 'balanced';
        state.formatOverride = entry.formatOverride || 'auto';
        state.done = new Set(entry.done || []);
        state.pinned = new Set(entry.pinned || []);
        state.dismissed = new Set(entry.dismissed || []);
        state.overrides = entry.overrides || {};
        $('chatInput').value = entry.raw;
        $('clubNameInput').value = entry.clubName;
        $('formatSelect').value = state.formatOverride;
        document.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.depth === state.depth));
        renderSamplePills();
        updateLiveDetection();
        runSummarize(true);
        closeDrawers();
        showToast(`Restored "${entry.clubName}".`);
      });
    });

    body.querySelectorAll('[data-delete-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const updated = loadHistory().filter((x) => x.id !== btn.dataset.deleteId);
        saveHistoryList(updated);
        renderHistoryList();
      });
    });
  }

  // AI Boost Modal
  function loadApiCfg() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.apiCfg) || '{}');
    } catch (e) {
      return {};
    }
  }

  function openAIModal() {
    if (!state.parsed) {
      showToast('Paste and summarize a chat thread first.');
      return;
    }
    const prompt = Exporters.buildLLMPrompt(state.parsed, state.summary.meta.clubName);
    $('llmPromptOutput').value = prompt;
    const cfg = loadApiCfg();
    if (cfg.provider) $('apiProvider').value = cfg.provider;
    if (cfg.key) $('apiKeyInput').value = cfg.key;
    if (cfg.endpoint) $('apiEndpoint').value = cfg.endpoint;
    toggleEndpointVisibility();
    $('aiApiStatus').classList.add('hidden');
    $('aiBackdrop').classList.remove('hidden');
    $('aiModal').classList.remove('hidden');
  }

  function closeAIModal() {
    $('aiBackdrop').classList.add('hidden');
    $('aiModal').classList.add('hidden');
  }

  function toggleEndpointVisibility() {
    $('customEndpointWrap').classList.toggle('hidden', $('apiProvider').value !== 'openai');
  }

  function showApiStatus(msg, isError) {
    const el = $('aiApiStatus');
    el.textContent = msg;
    el.classList.toggle('error', !!isError);
    el.classList.remove('hidden');
  }

  async function runAITldr() {
    const provider = $('apiProvider').value;
    const key = $('apiKeyInput').value.trim();
    const endpoint = $('apiEndpoint').value.trim();
    if (!key) {
      showApiStatus('Please enter an API key first (or use Copy Prompt for free).', true);
      return;
    }

    const transcript = state.parsed.messages.slice(0, 200)
      .map((m) => `[${m.timeStr}] ${m.sender}: ${m.text}`).join('\n');
    const prompt = `Summarize this club group chat in 3 concise sentences highlighting the main decision, key announcements/dates, and open questions. Do not use markdown bullet lists or invent facts.\n\n${transcript}`;

    showApiStatus('Generating concise AI Executive TL;DR…', false);
    $('btnRunAISummary').disabled = true;

    try {
      let text = '';
      if (provider === 'gemini') {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(key)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
        const data = await res.json();
        text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      } else {
        const url = endpoint || 'https://api.openai.com/v1/chat/completions';
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${key}`
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.2
          })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
        const data = await res.json();
        text = data.choices?.[0]?.message?.content || '';
      }

      if (!text.trim()) throw new Error('Provider returned an empty response.');
      state.aiTldr = text.trim();
      renderSummary();
      showApiStatus('Updated Executive TL;DR with AI!', false);
      showToast('AI TL;DR updated.');
      setTimeout(closeAIModal, 700);
    } catch (err) {
      showApiStatus(`Request failed: ${err.message}`, true);
    } finally {
      $('btnRunAISummary').disabled = false;
    }
  }

  // File Upload / Drag & Drop
  function handleFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = String(e.target.result || '');
      state.activeSampleId = null;
      state.speakerFilter = 'all';
      state.aiTldr = null;
      resetItemAnnotations();
      $('chatInput').value = content;
      const baseName = file.name.replace(/\.[^.]+$/, '').replace(/^WhatsApp Chat with\s+/i, '').replace(/[_-]+/g, ' ').trim();
      if (baseName) $('clubNameInput').value = baseName;
      renderSamplePills();
      updateLiveDetection();
      runSummarize(true);
      showToast(`Loaded "${file.name}" (${content.split('\n').length} lines).`);
    };
    reader.readAsText(file);
  }

  // Bind All Static Events
  function bindEvents() {
    $('btnTheme').addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
    });

    $('chatInput').addEventListener('input', () => {
      state.activeSampleId = null;
      state.aiTldr = null;
      renderSamplePills();
      updateLiveDetection();
    });

    $('chatInput').addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        runSummarize(true);
      }
    });

    $('formatSelect').addEventListener('change', () => {
      updateLiveDetection();
      if ($('chatInput').value.trim()) runSummarize(false);
    });

    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.depth = btn.dataset.depth;
        document.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        if ($('chatInput').value.trim()) runSummarize(false);
      });
    });

    $('btnSummarize').addEventListener('click', () => runSummarize(true));

    $('btnClear').addEventListener('click', () => {
      $('chatInput').value = '';
      $('clubNameInput').value = '';
      state.activeSampleId = null;
      state.speakerFilter = 'all';
      state.aiTldr = null;
      resetItemAnnotations();
      renderSamplePills();
      updateLiveDetection();
      $('emptyState').classList.remove('hidden');
      $('summaryContent').classList.add('hidden');
      $('mobileInsightBadge').textContent = '0';
    });

    $('btnEmptyLoadSample').addEventListener('click', () => {
      if (Samples[0]) loadSample(Samples[0].id, true);
    });

    $('fileUpload').addEventListener('change', (e) => {
      handleFile(e.target.files[0]);
      e.target.value = '';
    });

    // Drag & Drop
    const dropZone = $('dropZone');
    ['dragenter', 'dragover'].forEach((evt) => {
      dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropZone.classList.add('drop-zone-active');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropZone.classList.remove('drop-zone-active');
      });
    });
    dropZone.addEventListener('drop', (e) => {
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handleFile(file);
    });

    // Mobile Tabs
    document.querySelectorAll('.mobile-tab').forEach((btn) => {
      btn.addEventListener('click', () => setMobilePane(btn.dataset.pane));
    });

    // Summary Section Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeTab = btn.dataset.tab;
        renderSummary();
      });
    });

    // Search
    $('searchInput').addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderSummary();
    });

    $('btnClearSpeaker').addEventListener('click', () => {
      state.speakerFilter = 'all';
      runSummarize(false);
    });

    // Copy for WhatsApp
    $('btnCopyWA').addEventListener('click', async () => {
      if (!state.summary) return;
      const text = Exporters.formatWhatsApp(
        { ...state.summary, tldr: state.aiTldr || state.summary.tldr },
        state
      );
      const ok = await Exporters.copyToClipboard(text);
      showToast(ok ? 'Copied WhatsApp-ready summary!' : 'Could not access clipboard.');
    });

    // Export Dropdown
    const exportBtn = $('btnExportMenu');
    const exportMenu = $('exportMenu');
    exportBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = exportMenu.classList.contains('hidden');
      exportMenu.classList.toggle('hidden', !willOpen);
      exportBtn.setAttribute('aria-expanded', String(willOpen));
    });

    document.addEventListener('click', () => {
      exportMenu.classList.add('hidden');
      exportBtn.setAttribute('aria-expanded', 'false');
    });

    exportMenu.querySelectorAll('[data-export]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!state.summary) return;
        const enrichedSummary = { ...state.summary, tldr: state.aiTldr || state.summary.tldr };
        const baseFile = slugify(enrichedSummary.meta.clubName);
        switch (btn.dataset.export) {
          case 'md-copy': {
            const ok = await Exporters.copyToClipboard(Exporters.formatMarkdown(enrichedSummary, state));
            showToast(ok ? 'Copied Markdown summary!' : 'Copy failed.');
            break;
          }
          case 'md-dl':
            Exporters.downloadFile(`${baseFile}-summary.md`, Exporters.formatMarkdown(enrichedSummary, state), 'text/markdown;charset=utf-8');
            showToast('Downloaded Markdown file.');
            break;
          case 'txt-dl':
            Exporters.downloadFile(`${baseFile}-summary.txt`, Exporters.formatPlainText(enrichedSummary, state), 'text/plain;charset=utf-8');
            showToast('Downloaded plain text summary.');
            break;
          case 'print':
            window.print();
            break;
          case 'save':
            saveCurrentBriefToHistory();
            break;
        }
      });
    });

    // Drawers
    $('btnThreadView').addEventListener('click', () => openTranscriptDrawer(null));
    $('btnHistory').addEventListener('click', openHistoryDrawer);
    $('transcriptBackdrop').addEventListener('click', closeDrawers);
    $('historyBackdrop').addEventListener('click', closeDrawers);
    document.querySelectorAll('[data-close-drawer]').forEach((btn) => btn.addEventListener('click', closeDrawers));
    $('transcriptSearch').addEventListener('input', (e) => {
      if (state.parsed) renderTranscriptList(e.target.value, null);
    });

    // AI Modal
    $('btnAIModal').addEventListener('click', openAIModal);
    $('btnCloseAI').addEventListener('click', closeAIModal);
    $('aiBackdrop').addEventListener('click', closeAIModal);
    $('apiProvider').addEventListener('change', toggleEndpointVisibility);

    document.querySelectorAll('.modal-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.aiTab;
        document.querySelectorAll('.modal-tab').forEach((t) => t.classList.toggle('active', t === tab));
        $('aiTabPrompt').classList.toggle('hidden', target !== 'prompt');
        $('aiTabApi').classList.toggle('hidden', target !== 'api');
      });
    });

    $('btnCopyPrompt').addEventListener('click', async () => {
      const ok = await Exporters.copyToClipboard($('llmPromptOutput').value);
      showToast(ok ? 'Prompt copied! Paste it into ChatGPT, Claude, or Gemini.' : 'Copy failed.');
    });

    $('btnSaveApiKey').addEventListener('click', () => {
      const cfg = {
        provider: $('apiProvider').value,
        key: $('apiKeyInput').value.trim(),
        endpoint: $('apiEndpoint').value.trim()
      };
      localStorage.setItem(STORAGE_KEYS.apiCfg, JSON.stringify(cfg));
      showApiStatus(cfg.key ? 'API key saved locally in this browser.' : 'API key cleared.', false);
    });

    $('btnRunAISummary').addEventListener('click', runAITldr);

    // Escape closes overlays
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeDrawers();
        closeAIModal();
        exportMenu.classList.add('hidden');
      }
    });
  }

  // Boot
  function init() {
    initTheme();
    updateSavedBadge();
    renderSamplePills();
    bindEvents();
    if (Samples.length > 0) {
      loadSample(Samples[0].id, true);
    } else {
      $('emptyState').classList.remove('hidden');
      $('summaryContent').classList.add('hidden');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
