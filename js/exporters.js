(function (global) {
  'use strict';

  function formatWhatsApp(summary, state) {
    const active = getActiveItems(summary, state);
    const lines = [];
    lines.push(`*${summary.meta.clubName} — Chat Summary*`);
    if (summary.meta.dateSpanText) {
      lines.push(`_${summary.meta.dateSpanText} · ${summary.meta.messageCount} msgs distilled_`);
    }
    lines.push('');
    lines.push(`*TL;DR:* ${summary.tldr}`);

    if (active.announcements.length) {
      lines.push('');
      lines.push('📢 *KEY ANNOUNCEMENTS*');
      active.announcements.forEach((item) => {
        const pin = item._pinned ? '⭐ ' : '';
        lines.push(`• ${pin}${item.text} _(${item.sender})_`);
      });
    }

    if (active.decisions.length) {
      lines.push('');
      lines.push('✅ *DECISIONS MADE*');
      active.decisions.forEach((item) => {
        const votes = item.supportCount >= 2 ? ` [${item.supportCount + 1} aligned]` : '';
        const pin = item._pinned ? '⭐ ' : '';
        lines.push(`• ${pin}${item.text}${votes}`);
      });
    }

    if (active.polls.length) {
      lines.push('');
      lines.push('📊 *POLL RESULTS*');
      active.polls.forEach((poll) => {
        const winner = poll.winner ? ` → Winner: *${poll.winner}*` : '';
        lines.push(`• ${poll.question}${winner}`);
      });
    }

    if (active.actions.length) {
      lines.push('');
      lines.push('📝 *ACTION ITEMS*');
      active.actions.forEach((item) => {
        const check = item._done ? '☑' : '☐';
        const due = item.dueDate ? ` (due ${item.dueDate})` : '';
        lines.push(`${check} *${item.assignee || item.sender}:* ${item.text}${due}`);
      });
    }

    if (active.questions.length) {
      lines.push('');
      lines.push('❓ *STILL OPEN / NEEDS INPUT*');
      active.questions.forEach((item) => {
        lines.push(`• ${item.text} _(${item.sender})_`);
      });
    }

    if (summary.links.length) {
      lines.push('');
      lines.push('🔗 *LINKS*');
      summary.links.slice(0, 8).forEach((l) => {
        lines.push(`• ${l.url}`);
      });
    }

    lines.push('');
    lines.push('_Generated locally with ThreadBrief_');
    return lines.join('\n');
  }

  function formatMarkdown(summary, state) {
    const active = getActiveItems(summary, state);
    const lines = [];
    lines.push(`# ${summary.meta.clubName} — Chat Summary`);
    lines.push('');
    lines.push(`> **Source:** ${summary.meta.formatLabel} · **Messages:** ${summary.meta.messageCount} · **Members:** ${summary.meta.participantCount}${summary.meta.dateSpanText ? ` · **Dates:** ${summary.meta.dateSpanText}` : ''}`);
    lines.push('');
    lines.push('## Executive TL;DR');
    lines.push(summary.tldr);

    if (active.announcements.length) {
      lines.push('');
      lines.push('## Key Announcements');
      active.announcements.forEach((item) => {
        lines.push(`- ${item._pinned ? '⭐ ' : ''}${item.text} — *${item.sender}*${item.timeStr ? ` (${item.timeStr})` : ''}`);
      });
    }

    if (active.decisions.length) {
      lines.push('');
      lines.push('## Decisions Made');
      active.decisions.forEach((item) => {
        const sup = item.supportCount >= 2 ? ` (${item.supportCount} confirmations)` : '';
        lines.push(`- ${item._pinned ? '⭐ ' : ''}${item.text}${sup} — *${item.sender}*`);
      });
    }

    if (active.actions.length) {
      lines.push('');
      lines.push('## Action Items');
      active.actions.forEach((item) => {
        const mark = item._done ? 'x' : ' ';
        const due = item.dueDate ? ` *(due: ${item.dueDate})*` : '';
        lines.push(`- [${mark}] **${item.assignee || item.sender}**: ${item.text}${due}`);
      });
    }

    if (active.polls.length) {
      lines.push('');
      lines.push('## Poll Results');
      active.polls.forEach((poll) => {
        lines.push(`### ${poll.question}`);
        poll.options.forEach((opt) => {
          const isWin = poll.winner === opt.label ? ' **(Leading)**' : '';
          lines.push(`- ${opt.label}: ${opt.votes} vote${opt.votes === 1 ? '' : 's'}${isWin}`);
        });
      });
    }

    if (active.questions.length) {
      lines.push('');
      lines.push('## Open Questions');
      active.questions.forEach((item) => {
        lines.push(`- ${item.text} — *${item.sender}*`);
      });
    }

    if (summary.schedule.dates.length || summary.schedule.venues.length) {
      lines.push('');
      lines.push('## Dates & Venues');
      summary.schedule.dates.forEach((d) => {
        lines.push(`- **${d.value}${d.time ? ` (${d.time})` : ''}**: ${d.context}`);
      });
      summary.schedule.venues.forEach((v) => {
        lines.push(`- **Venue — ${v.value}**: ${v.context}`);
      });
    }

    if (summary.links.length) {
      lines.push('');
      lines.push('## Links & Resources');
      summary.links.forEach((l) => {
        lines.push(`- [${l.url}](${l.url}) — ${l.context} (*${l.sender}*)`);
      });
    }

    return lines.join('\n');
  }

  function formatPlainText(summary, state) {
    return formatMarkdown(summary, state)
      .replace(/^#+\s*/gm, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/^>\s*/gm, '');
  }

  function buildLLMPrompt(parsed, clubName) {
    const cleaned = parsed.messages
      .slice(0, 250)
      .map((m) => `[${m.dateStr ? m.dateStr + ' ' : ''}${m.timeStr}] ${m.sender}: ${m.text}`)
      .join('\n');

    return `You are helping a student/community club secretary summarize a noisy group chat.
Club Name: ${clubName || 'Club Group Chat'}

Please read the cleaned chat log below and produce a concise, structured summary with these exact sections:
1. **TL;DR** (2–3 crisp sentences)
2. **Key Announcements** (bullet points with who announced it)
3. **Decisions Made** (include what was agreed, pricing/dates/venues, and consensus level)
4. **Action Items** (checkbox list with Assignee + Due Date if mentioned)
5. **Open Questions** (anything still unresolved or waiting on confirmation)
6. **Important Dates, Venues & Links**

Rules:
- Ignore casual banter, jokes, emojis, and duplicate confirmations.
- Never invent details not present in the transcript.
- Flag any changed/updated plans clearly (use the latest decision).

CHAT TRANSCRIPT:
"""
${cleaned}
"""`;
  }

  function getActiveItems(summary, state) {
    const dismissed = (state && state.dismissed) || new Set();
    const pinned = (state && state.pinned) || new Set();
    const done = (state && state.done) || new Set();
    const overrides = (state && state.overrides) || {};

    const buckets = {
      announcements: [],
      decisions: [],
      actions: [],
      questions: [],
      polls: summary.polls || []
    };

    const all = [
      ...summary.announcements,
      ...summary.decisions,
      ...summary.actions,
      ...summary.questions
    ];

    for (const item of all) {
      if (dismissed.has(item.id)) continue;
      const targetCat = overrides[item.id] || item.category;
      const enriched = {
        ...item,
        category: targetCat,
        _pinned: pinned.has(item.id),
        _done: done.has(item.id)
      };
      if (targetCat === 'announcement') buckets.announcements.push(enriched);
      else if (targetCat === 'decision') buckets.decisions.push(enriched);
      else if (targetCat === 'action') buckets.actions.push(enriched);
      else if (targetCat === 'question') buckets.questions.push(enriched);
    }

    // Sort pinned items to the top
    ['announcements', 'decisions', 'actions', 'questions'].forEach((k) => {
      buckets[k].sort((a, b) => (b._pinned ? 1 : 0) - (a._pinned ? 1 : 0));
    });

    return buckets;
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (e) {
        // Fallback below
      }
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  global.ThreadBriefExporters = {
    getActiveItems,
    formatWhatsApp,
    formatMarkdown,
    formatPlainText,
    buildLLMPrompt,
    downloadFile,
    copyToClipboard
  };
})(window);
