(function (global) {
  'use strict';

  const SYSTEM_PATTERNS = [
    /messages and calls are end-to-end encrypted/i,
    /created group\s+"/i,
    /added you$/i,
    /you were added$/i,
    /joined using this group's invite link/i,
    /\bleft$/i,
    /\bremoved\s+/i,
    /changed the subject from/i,
    /changed this group's icon/i,
    /changed the group description/i,
    /changed your security code/i,
    /waiting for this message/i,
    /this message was deleted/i,
    /you deleted this message/i,
    /pinned a message/i,
    /missed (?:voice|video) call/i,
    /turned on disappearing messages/i
  ];

  const MEDIA_ONLY_PATTERNS = [
    /^<media omitted>$/i,
    /^image omitted$/i,
    /^video omitted$/i,
    /^audio omitted$/i,
    /^sticker omitted$/i,
    /^gif omitted$/i,
    /^document omitted$/i,
    /^contact card omitted$/i,
    /^\[photo\]$/i,
    /^\[sticker\]$/i
  ];

  function normalizeText(raw) {
    return (raw || '')
      .replace(/^\uFEFF/, '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
      .replace(/\u202f/g, ' ');
  }

  function isSystemContent(text) {
    const trimmed = text.trim();
    if (!trimmed) return true;
    return SYSTEM_PATTERNS.some((rx) => rx.test(trimmed));
  }

  function isMediaOnly(text) {
    const trimmed = text.trim();
    return MEDIA_ONLY_PATTERNS.some((rx) => rx.test(trimmed));
  }

  function cleanSender(sender) {
    return (sender || 'Unknown')
      .replace(/^[~@]+/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseDateLoose(dateStr, timeStr) {
    if (!dateStr) return null;
    const d = dateStr.trim();
    const t = (timeStr || '00:00').trim();

    let year, month, day;
    // ISO YYYY-MM-DD or YYYY/MM/DD
    let m = d.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/);
    if (m) {
      year = parseInt(m[1], 10);
      month = parseInt(m[2], 10);
      day = parseInt(m[3], 10);
    } else {
      // MM/DD/YYYY or DD/MM/YYYY
      m = d.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})$/);
      if (m) {
        let a = parseInt(m[1], 10);
        let b = parseInt(m[2], 10);
        year = parseInt(m[3], 10);
        if (year < 100) year += 2000;
        if (a > 12 && b <= 12) {
          day = a;
          month = b;
        } else {
          // Default MM/DD when ambiguous
          month = a;
          day = b;
        }
      }
    }

    if (!year || !month || !day) return null;

    let hour = 0;
    let minute = 0;
    let second = 0;
    const tm = t.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);
    if (tm) {
      hour = parseInt(tm[1], 10);
      minute = parseInt(tm[2], 10);
      second = tm[3] ? parseInt(tm[3], 10) : 0;
      const ap = (tm[4] || '').toLowerCase();
      if (ap === 'pm' && hour < 12) hour += 12;
      if (ap === 'am' && hour === 12) hour = 0;
    }

    const dt = new Date(year, month - 1, day, hour, minute, second);
    return isNaN(dt.getTime()) ? null : dt;
  }

  function detectFormat(lines) {
    const sample = lines.slice(0, 60);
    const counts = {
      whatsapp_ios: 0,
      whatsapp_android: 0,
      bracket_iso: 0,
      slack_like: 0,
      plain_colon: 0
    };

    const rxIOS = /^\[(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?)\]\s+([^:]+):\s*(.*)$/i;
    const rxAndroid = /^(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?)\s*[-–—]\s*(.*)$/i;
    const rxBracketISO = /^\[(\d{4}[\/.\-]\d{1,2}[\/.\-]\d{1,2})\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?)\]\s+([^:]+):\s*(.*)$/i;
    const rxSlack = /^([A-Za-z][A-Za-z0-9 ._'-]{1,28})\s+\[?(\d{1,2}:\d{2}(?:\s*[ap]m)?)\]?\s*$/i;
    const rxColon = /^([A-Za-z][A-Za-z0-9 ._'-]{1,26}):\s+(.+)$/;

    for (const line of sample) {
      const l = line.trim();
      if (!l) continue;
      if (rxIOS.test(l)) counts.whatsapp_ios++;
      else if (rxAndroid.test(l)) counts.whatsapp_android++;
      else if (rxBracketISO.test(l)) counts.bracket_iso++;
      else if (rxSlack.test(l)) counts.slack_like++;
      else if (rxColon.test(l) && !/^(OPTION|POLL|http|https|Note|Update|FYI|Decision|Important|Reminder|Venue|Date|Time|Link|Action)/i.test(l)) {
        counts.plain_colon++;
      }
    }

    const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    if (!best || best[1] === 0) return 'plain_lines';
    return best[0];
  }

  function formatDisplayLabel(fmt) {
    switch (fmt) {
      case 'whatsapp_ios': return 'WhatsApp (iOS)';
      case 'whatsapp_android': return 'WhatsApp (Android)';
      case 'bracket_iso': return 'Telegram / Discord';
      case 'slack_like': return 'Slack';
      case 'plain_colon': return 'Plain Chat';
      default: return 'Unstructured Notes';
    }
  }

  function parseChat(rawInput, formatOverride) {
    const normalized = normalizeText(rawInput);
    const lines = normalized.split('\n');
    const format = (formatOverride && formatOverride !== 'auto') ? formatOverride : detectFormat(lines);

    const rxIOS = /^\[(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?)\]\s+([^:]+):\s*(.*)$/i;
    const rxIOSSys = /^\[(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?)\]\s+(.*)$/i;
    const rxAndroid = /^(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?)\s*[-–—]\s*(.*)$/i;
    const rxBracketISO = /^\[(\d{4}[\/.\-]\d{1,2}[\/.\-]\d{1,2})\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?)\]\s+([^:]+):\s*(.*)$/i;
    const rxSlackHeader = /^([A-Za-z][A-Za-z0-9 ._'-]{1,28})\s+\[?(\d{1,2}:\d{2}(?:\s*[ap]m)?)\]?\s*$/i;
    const rxColon = /^([A-Za-z][A-Za-z0-9 ._'-]{1,26}):\s+(.+)$/;

    const messages = [];
    const systemEvents = [];
    const omittedMedia = [];
    let current = null;
    let pendingSlack = null;
    let idCounter = 1;

    function pushMessage(msg) {
      if (!msg) return;
      const text = (msg.text || '').trim();
      if (!text) return;

      if (msg.isSystem || isSystemContent(text)) {
        systemEvents.push({ ...msg, text });
        return;
      }

      if (isMediaOnly(text)) {
        omittedMedia.push({ ...msg, text });
        return;
      }

      messages.push({
        id: idCounter++,
        sender: cleanSender(msg.sender),
        dateStr: msg.dateStr || '',
        timeStr: msg.timeStr || '',
        timestamp: parseDateLoose(msg.dateStr, msg.timeStr),
        text
      });
    }

    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const line = rawLine.trim();
      if (!line) {
        if (current) current.text += '\n';
        continue;
      }

      // Slack multi-line header pattern
      if (format === 'slack_like') {
        const sm = line.match(rxSlackHeader);
        if (sm) {
          pushMessage(current);
          current = null;
          pendingSlack = { sender: sm[1], dateStr: '', timeStr: sm[2], text: '' };
          continue;
        }
        if (pendingSlack) {
          if (!current) {
            current = { ...pendingSlack, text: line };
            pendingSlack = null;
          }
          continue;
        }
      }

      let matched = false;

      if (format === 'whatsapp_ios' || format === 'auto') {
        const m = line.match(rxIOS);
        if (m) {
          pushMessage(current);
          current = { dateStr: m[1], timeStr: m[2], sender: m[3], text: m[4], isSystem: false };
          matched = true;
        } else {
          const ms = line.match(rxIOSSys);
          if (ms && isSystemContent(ms[3])) {
            pushMessage(current);
            current = null;
            systemEvents.push({ dateStr: ms[1], timeStr: ms[2], sender: 'System', text: ms[3] });
            matched = true;
          }
        }
      }

      if (!matched && (format === 'whatsapp_android' || format === 'auto')) {
        const m = line.match(rxAndroid);
        if (m) {
          pushMessage(current);
          const body = m[3];
          const sepIdx = body.indexOf(': ');
          if (sepIdx > 0 && sepIdx < 42 && !isSystemContent(body)) {
            current = {
              dateStr: m[1],
              timeStr: m[2],
              sender: body.slice(0, sepIdx),
              text: body.slice(sepIdx + 2),
              isSystem: false
            };
          } else {
            current = null;
            systemEvents.push({ dateStr: m[1], timeStr: m[2], sender: 'System', text: body });
          }
          matched = true;
        }
      }

      if (!matched && format === 'bracket_iso') {
        const m = line.match(rxBracketISO);
        if (m) {
          pushMessage(current);
          current = { dateStr: m[1], timeStr: m[2], sender: m[3], text: m[4], isSystem: false };
          matched = true;
        }
      }

      if (!matched && format === 'plain_colon') {
        const m = line.match(rxColon);
        const blockedPrefix = /^(OPTION|POLL|http|https|Note|Update|FYI|Decision|Important|Reminder|Venue|Date|Time|Link|Action|Budget|Deadline|Finalized|Decided|Announcement)$/i;
        if (m && !blockedPrefix.test(m[1].trim())) {
          pushMessage(current);
          current = { dateStr: '', timeStr: '', sender: m[1], text: m[2], isSystem: false };
          matched = true;
        }
      }

      if (!matched && format === 'plain_lines') {
        pushMessage(current);
        current = { dateStr: '', timeStr: '', sender: 'Note', text: line, isSystem: false };
        matched = true;
      }

      if (!matched) {
        if (current) {
          current.text += (current.text.endsWith('\n') ? '' : '\n') + line;
        } else {
          current = { dateStr: '', timeStr: '', sender: 'Note', text: line, isSystem: false };
        }
      }
    }

    pushMessage(current);

    // Extract polls from messages
    const polls = [];
    messages.forEach((msg) => {
      if (/^POLL:/i.test(msg.text) || /\nPOLL:/i.test(msg.text)) {
        const pollLines = msg.text.split('\n').map((l) => l.trim()).filter(Boolean);
        let question = '';
        const options = [];
        for (const pl of pollLines) {
          const qm = pl.match(/^POLL:\s*(.+)$/i);
          if (qm) {
            question = qm[1].trim();
            continue;
          }
          const om = pl.match(/^OPTION:\s*(.+?)(?:\s*\((\d+)\s*votes?\))?$/i);
          if (om) {
            options.push({
              label: om[1].trim(),
              votes: om[2] ? parseInt(om[2], 10) : 0
            });
          }
        }
        if (question && options.length > 0) {
          const sorted = [...options].sort((a, b) => b.votes - a.votes);
          const totalVotes = options.reduce((acc, o) => acc + o.votes, 0);
          polls.push({
            id: `poll-${msg.id}`,
            messageId: msg.id,
            sender: msg.sender,
            dateStr: msg.dateStr,
            timeStr: msg.timeStr,
            question,
            options,
            totalVotes,
            winner: sorted[0] && sorted[0].votes > 0 ? sorted[0].label : null
          });
        }
      }
    });

    // Participants summary
    const participantMap = new Map();
    for (const m of messages) {
      if (!participantMap.has(m.sender)) {
        participantMap.set(m.sender, { name: m.sender, count: 0, chars: 0 });
      }
      const p = participantMap.get(m.sender);
      p.count++;
      p.chars += m.text.length;
    }
    const participants = [...participantMap.values()].sort((a, b) => b.count - a.count);

    // Date range
    const dated = messages.filter((m) => m.timestamp).sort((a, b) => a.timestamp - b.timestamp);
    const dateRange = dated.length
      ? {
          start: dated[0].timestamp,
          end: dated[dated.length - 1].timestamp,
          startLabel: dated[0].dateStr,
          endLabel: dated[dated.length - 1].dateStr
        }
      : null;

    // Infer club name from system events if present
    let inferredTitle = '';
    for (const se of systemEvents) {
      const m = se.text.match(/changed the subject from .+? to "([^"]+)"/i) ||
                se.text.match(/created group "([^"]+)"/i);
      if (m) {
        inferredTitle = m[1];
        break;
      }
    }

    return {
      format,
      formatLabel: formatDisplayLabel(format),
      totalLines: lines.length,
      messages,
      systemEvents,
      omittedMedia,
      polls,
      participants,
      dateRange,
      inferredTitle
    };
  }

  global.ThreadBriefParser = {
    parseChat,
    detectFormat,
    formatDisplayLabel
  };
})(window);
