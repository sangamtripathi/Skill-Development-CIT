(function (global) {
  'use strict';

  const ANNOUNCEMENT_PATTERNS = [
    { rx: /\b(announcement|important|urgent|heads up|mandatory|fyi|note|safety note|backup plan)\s*[:!\-—]/i, w: 5 },
    { rx: /\b(quick reminder|reminder|squad update|update)\s*[:!\-—]/i, w: 4.5 },
    { rx: /\b(officially|confirmed|rescheduled|postponed|cancelled|canceled|moved to|moving the venue|relocated|locked for|deadline|closes|registration|mandatory|no exceptions)\b/i, w: 3 },
    { rx: /\b(everyone|@all|@everyone|team,|hey everyone|trail crew)\b/i, w: 1.5 },
    { rx: /\b(briefing|rehearsal|kickoff|keynote|meeting|call|gala|showcase|hackathon|tournament)\b/i, w: 1.2 },
    { rx: /\b(please share|please download|please submit|please venmo|please update|update all flyers)\b/i, w: 2.5 },
    { rx: /\b(not field|sharp|at \d{1,2}(?::\d{2})?\s*(?:am|pm)|room \d+|hall|field \d+|google meet|zoom)\b/i, w: 1.4 }
  ];

  const DECISION_PATTERNS = [
    { rx: /\b(decision|decided|finalized|final call|settled then|unanimous|agreed|locked in|approved|consensus|congrats)\s*[:!\-—,]?/i, w: 5 },
    { rx: /\b(we'll go with|let's go with|we're doing|we are doing|sounds good,?\s+we'll|let's lock|budget approved|date is set|officially locked|acting vice-captain)\b/i, w: 4.5 },
    { rx: /\b(won't|will be|ordering \d+|discount code|backup plan)\b/i, w: 1.8 },
    { rx: /\b(definitely|for sure|moving forward|selected|chosen|winner is)\b/i, w: 2.0 }
  ];

  const ACTION_PATTERNS = [
    { rx: /\b(i'll|i will|i can|i've got|on it!|will email|will call|will bring|will handle|can handle)\b/i, w: 4 },
    { rx: /\b(can you|could you|please|need to|needs to|don't forget|make sure|follow up|action item|to-do|todo)\b/i, w: 3 },
    { rx: /@[A-Za-z][A-Za-z0-9_]+/, w: 2.5 },
    { rx: /\b(print|printed|design|draft|send|share|submit|upload|order|place the order|collect|pick up|buy|bring|call|email|verify|set up|setup|book|prepare|update)\b/i, w: 1.6 }
  ];

  const AGREEMENT_RX = /^(\+1\b|agreed\b|yes+\b|yep\b|yup\b|works for me\b|sounds good\b|love that\b|definitely\b|for sure\b|down\b|in\b|copy that\b|on it\b|👍|🙌|💯|🔥|👏)/i;
  const CHITCHAT_RX = /^(lol+|haha+|lmao+|nice+|cool+|thanks+|thank you+|see you|can't wait|yess+|oh nice|copy that|appreciate it|massive win|let's go+|\+1|agreed!?|👍+|🙌+|😂+|🔥+)$/i;

  const URL_RX = /(https?:\/\/[^\s<>()]+[^\s<>().,;!?])/gi;
  const DATE_RX = /\b((?:next\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|tonight|today|this weekend)(?:,?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}(?:st|nd|rd|th)?)?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}(?:st|nd|rd|th)?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/gi;
  const TIME_RX = /\b(\d{1,2}:\d{2}\s*(?:am|pm)|\d{1,2}\s*(?:am|pm)|\d{1,2}:\d{2}\s*(?:hours|hrs))\b/gi;
  const VENUE_RX = /\b((?:innovation|grand terrace|humanities|north campus|west turf|student|main|science|engineering)\s+(?:hall|room|field|lot|center|lab|auditorium|building)(?:\s+\w+)?(?:\s+\d+)?|room\s+\d+[a-z]?|lab\s+[a-z0-9]+|field\s+\d+|google meet|zoom|boulderhaus|pinecrest loop|cedar falls|joe's pizza|campus deli|eventbrite)\b/gi;
  const MONEY_RX = /(\$\d+(?:\.\d{1,2})?(?:\s*(?:per person|\/person|\/ticket|each|budget))?)/gi;

  const STOPWORDS = new Set([
    'the','and','for','that','this','with','you','your','are','was','were','have','has','had','not','but','can','will','from','about','into','just','like','more','also','our','all','out','get','got','one','two','let','lets','who','what','when','where','why','how','hey','guys','team','still','very','way','some','any','too','there','their','they','them','its','been','being','would','could','should','before','after','then','than','yes','nah','yeah','sure','okay','good','great','nice','cool','wait','well','here','please','need','want','going','make','know','look','looks','time','day','next'
  ]);

  function uniqueMatches(text, rx) {
    const out = [];
    const seen = new Set();
    let m;
    const clone = new RegExp(rx.source, rx.flags);
    while ((m = clone.exec(text)) !== null) {
      const val = m[1] || m[0];
      const norm = val.trim().replace(/\s+/g, ' ');
      const key = norm.toLowerCase();
      if (norm.length > 1 && !seen.has(key)) {
        seen.add(key);
        out.push(norm);
      }
    }
    return out;
  }

  function cleanSnippet(text, maxLen) {
    const single = text.replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!maxLen || single.length <= maxLen) return single;
    return single.slice(0, maxLen - 1).trimEnd() + '…';
  }

  function extractAssignee(text, sender, allParticipants) {
    // 1. Explicit @mention
    const mentionMatch = text.match(/@([A-Za-z][A-Za-z0-9._-]+)/);
    if (mentionMatch) {
      const tag = mentionMatch[1].toLowerCase();
      if (tag === 'all' || tag === 'everyone') return 'Everyone';
      const found = allParticipants.find((p) =>
        p.name.toLowerCase().includes(tag) || p.name.split(' ')[0].toLowerCase() === tag
      );
      return found ? found.name : mentionMatch[1];
    }

    // 2. Named request: "Rohan can you...", "Sam, please..."
    const firstNames = allParticipants
      .map((p) => ({ full: p.name, first: p.name.split(' ')[0] }))
      .filter((p) => p.first.length > 2);

    for (const p of firstNames) {
      const rxAsk = new RegExp(`\\b${escapeRx(p.first)}[,\\s]+(?:can you|could you|please|will you)`, 'i');
      if (rxAsk.test(text)) return p.full;
    }

    // 3. Everyone broadcast
    if (/\b(everyone please|all members|please submit your|please download|please share)\b/i.test(text)) {
      return 'Everyone';
    }

    // 4. First-person commitment
    if (/\b(i'll|i will|i can|i've got|on it!|will email|will call|will bring|will handle)\b/i.test(text)) {
      return sender;
    }

    return sender;
  }

  function escapeRx(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function scorePatterns(text, patterns) {
    let score = 0;
    const hits = [];
    for (const p of patterns) {
      if (p.rx.test(text)) {
        score += p.w;
        hits.push(p.rx.source);
      }
    }
    return { score, hits };
  }

  function isChitChat(text) {
    const t = text.trim();
    if (t.length < 4) return true;
    if (CHITCHAT_RX.test(t)) return true;
    if (t.length < 22 && !/[?$@]/.test(t) && !/\b(ok|yes|no|am|pm|room|lab|hall|field|dec|jan)\b/i.test(t)) {
      const words = t.split(/\s+/);
      if (words.length <= 3) return true;
    }
    return false;
  }

  function countAgreementSupport(messages, idx) {
    const baseMsg = messages[idx];
    let support = 0;
    const supporters = new Set();
    const limit = Math.min(messages.length, idx + 6);
    for (let j = idx + 1; j < limit; j++) {
      const next = messages[j];
      if (next.sender === baseMsg.sender) continue;
      if (AGREEMENT_RX.test(next.text.trim()) || /\b(agreed|works for me|plus one|sounds good|\+1|love that|for sure|definitely)\b/i.test(next.text)) {
        if (!supporters.has(next.sender)) {
          supporters.add(next.sender);
          support++;
        }
      }
    }
    return { count: support, supporters: [...supporters] };
  }

  function extractKeywords(text) {
    return text
      .toLowerCase()
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOPWORDS.has(w));
  }

  function titleFromKeywords(words, fallback) {
    if (!words.length) return fallback;
    const counts = new Map();
    for (const w of words) counts.set(w, (counts.get(w) || 0) + 1);
    const top = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([w]) => w.charAt(0).toUpperCase() + w.slice(1));
    return top.join(' · ') || fallback;
  }

  function clusterTopics(messages) {
    if (!messages.length) return [];
    const chapters = [];
    let current = { msgs: [messages[0]], keywords: extractKeywords(messages[0].text) };

    for (let i = 1; i < messages.length; i++) {
      const prev = messages[i - 1];
      const msg = messages[i];
      let gapMinutes = 0;
      if (prev.timestamp && msg.timestamp) {
        gapMinutes = (msg.timestamp - prev.timestamp) / 60000;
      }

      const newChapter =
        (gapMinutes > 18 && current.msgs.length >= 3) ||
        gapMinutes > 60 ||
        current.msgs.length >= 9;

      if (newChapter) {
        chapters.push(current);
        current = { msgs: [msg], keywords: extractKeywords(msg.text) };
      } else {
        current.msgs.push(msg);
        current.keywords.push(...extractKeywords(msg.text));
      }
    }
    chapters.push(current);

    return chapters.map((ch, idx) => {
      const first = ch.msgs[0];
      const last = ch.msgs[ch.msgs.length - 1];
      const speakers = [...new Set(ch.msgs.map((m) => m.sender))];
      return {
        id: `topic-${idx + 1}`,
        index: idx + 1,
        title: titleFromKeywords(ch.keywords, `Discussion ${idx + 1}`),
        timeRange: first.timeStr && last.timeStr
          ? (first.timeStr === last.timeStr ? first.timeStr : `${first.timeStr} – ${last.timeStr}`)
          : '',
        dateStr: first.dateStr || '',
        messageCount: ch.msgs.length,
        speakers,
        messageIds: ch.msgs.map((m) => m.id),
        preview: cleanSnippet(ch.msgs.find((m) => m.text.length > 30)?.text || first.text, 125)
      };
    });
  }

  function isQuestionResolved(messages, idx) {
    const q = messages[idx];
    const limit = Math.min(messages.length, idx + 5);
    const qText = q.text.toLowerCase();

    // If explicitly marked "still waiting" or "should we allow", usually open unless settled
    for (let j = idx + 1; j < limit; j++) {
      const r = messages[j];
      const rt = r.text.toLowerCase();
      if (r.sender === q.sender) continue;
      if (/\b(discuss that on|finalize before|still waiting|let's discuss|not sure|anyone know)\b/i.test(rt)) {
        return false;
      }
      if (/\b(decision|decided|finalized|settled|we'll go with|sounds good,?\s+we'll|i'll bring|i've got|i'll pick|moving the venue|announcement:|unanimous|will call|will email|good question)\b/i.test(rt)) {
        return true;
      }
      // Direct short answer to location/gear question
      if (/still in|did we move/.test(qText) && /(room|lab|hall|field)/i.test(rt)) return true;
      if (/bringing|extra/.test(qText) && /\bi'll\b|\bi have\b|\bi've got\b/i.test(rt)) return true;
    }
    return false;
  }

  function buildExecutiveSummary(meta, announcements, decisions, actions, questions, schedule, polls) {
    const parts = [];
    const clubLabel = meta.clubName || 'The club';
    const msgWord = meta.messageCount === 1 ? 'message' : 'messages';
    const memberWord = meta.participantCount === 1 ? 'member' : 'members';

    let lead = `Across ${meta.messageCount} ${msgWord} from ${meta.participantCount} ${memberWord}`;
    if (meta.dateSpanText) lead += ` (${meta.dateSpanText})`;
    lead += `, ${clubLabel} surfaced `;

    const tally = [];
    if (announcements.length) tally.push(`${announcements.length} announcement${announcements.length === 1 ? '' : 's'}`);
    if (decisions.length) tally.push(`${decisions.length} decision${decisions.length === 1 ? '' : 's'}`);
    if (actions.length) tally.push(`${actions.length} action item${actions.length === 1 ? '' : 's'}`);
    if (!tally.length) tally.push('general discussion notes');

    parts.push(lead + formatList(tally) + '.');

    if (decisions.length) {
      parts.push(`Top decision: ${cleanSnippet(decisions[0].text, 130)}`);
    } else if (polls.length && polls[0].winner) {
      parts.push(`Leading poll result: "${polls[0].winner}" (${polls[0].question}).`);
    }

    if (announcements.length) {
      parts.push(`Key update: ${cleanSnippet(announcements[0].text, 130)}`);
    }

    if (questions.length) {
      parts.push(`${questions.length} open question${questions.length === 1 ? ' still needs' : 's still need'} confirmation before closing the loop.`);
    } else if (schedule.dates.length) {
      parts.push(`Next noted dates include ${schedule.dates.slice(0, 3).map((d) => d.value).join(', ')}.`);
    }

    return parts.join(' ');
  }

  function formatList(items) {
    if (items.length === 1) return items[0];
    if (items.length === 2) return `${items[0]} and ${items[1]}`;
    return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
  }

  function normalizeForDedup(text) {
    return text.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 55);
  }

  function summarize(parsed, options) {
    const opts = options || {};
    const depth = opts.depth || 'balanced'; // 'concise' | 'balanced' | 'detailed'
    const speakerFilter = opts.speaker || 'all';
    const clubName = (opts.clubName || parsed.inferredTitle || 'Club Group Chat').trim();

    const threshold = depth === 'concise' ? 4.0 : depth === 'detailed' ? 2.0 : 2.9;
    const allMessages = parsed.messages;
    const messages = speakerFilter === 'all'
      ? allMessages
      : allMessages.filter((m) => m.sender === speakerFilter);

    const announcements = [];
    const decisions = [];
    const actions = [];
    const questions = [];
    const links = [];
    const datesMap = new Map();
    const venuesMap = new Map();
    const moneyMap = new Map();

    const msgById = new Map(allMessages.map((m) => [m.id, m]));
    const indexById = new Map(allMessages.map((m, i) => [m.id, i]));

    // Track message-level stats for participants
    const statsBySpeaker = new Map();
    for (const p of parsed.participants) {
      statsBySpeaker.set(p.name, {
        name: p.name,
        messages: p.count,
        decisions: 0,
        announcements: 0,
        actionsAssigned: 0,
        actionsPosted: 0
      });
    }

    const usedPollMsgIds = new Set(parsed.polls.map((p) => p.messageId));

    for (let i = 0; i < allMessages.length; i++) {
      const msg = allMessages[i];
      if (speakerFilter !== 'all' && msg.sender !== speakerFilter) continue;
      if (usedPollMsgIds.has(msg.id)) continue;

      const text = msg.text;
      if (isChitChat(text)) continue;

      const foundUrls = uniqueMatches(text, URL_RX);
      const foundDates = uniqueMatches(text, DATE_RX);
      const foundTimes = uniqueMatches(text, TIME_RX);
      const foundVenues = uniqueMatches(text, VENUE_RX);
      const foundMoney = uniqueMatches(text, MONEY_RX);

      // Record links
      for (const url of foundUrls) {
        links.push({
          id: `link-${msg.id}-${links.length}`,
          url,
          context: cleanSnippet(text.replace(url, '').trim() || 'Shared link', 110),
          sender: msg.sender,
          dateStr: msg.dateStr,
          timeStr: msg.timeStr,
          messageId: msg.id
        });
      }

      // Record schedule / venues / money
      for (const d of foundDates) {
        const key = d.toLowerCase();
        if (!datesMap.has(key)) {
          datesMap.set(key, { value: d, time: foundTimes[0] || '', context: cleanSnippet(text, 100), sender: msg.sender, messageId: msg.id });
        }
      }
      for (const v of foundVenues) {
        const key = v.toLowerCase();
        if (!venuesMap.has(key)) {
          venuesMap.set(key, { value: v, context: cleanSnippet(text, 100), sender: msg.sender, messageId: msg.id });
        }
      }
      for (const mn of foundMoney) {
        const key = mn.toLowerCase();
        if (!moneyMap.has(key)) {
          moneyMap.set(key, { value: mn, context: cleanSnippet(text, 100), sender: msg.sender, messageId: msg.id });
        }
      }

      const annScore = scorePatterns(text, ANNOUNCEMENT_PATTERNS).score + (foundUrls.length ? 1.2 : 0) + (foundDates.length && foundTimes.length ? 1.1 : 0);
      const decRes = scorePatterns(text, DECISION_PATTERNS);
      const support = countAgreementSupport(allMessages, i);
      const decScore = decRes.score + (support.count >= 2 && text.length > 24 ? 2.8 : 0) + (support.count === 1 && /\b(let's|should we|we can|option|proposal)\b/i.test(text) ? 1.2 : 0);
      const actScore = scorePatterns(text, ACTION_PATTERNS).score;

      const isExplicitAnnouncement = /\b(announcement|reminder|squad update|important|urgent|safety note|update)\s*[:!\-—]/i.test(text);
      const isExplicitDecision = /\b(decision|decided|finalized|settled then|unanimous)\s*[:!\-—,]?/i.test(text);
      const isExplicitAction = /\b(i'll|i will|i've got|on it!|can you|could you|will email|will call|will bring)\b/i.test(text) ||
        (/\bi can\b/i.test(text) && !/\bi can borrow\b/i.test(text) && !text.trim().endsWith('?')) ||
        /@[A-Za-z][A-Za-z0-9_]+/.test(text);
      const isQuestion = text.includes('?') && /\b(should|which|when|where|who|what|how|any|anyone|do we|are we|is it|can someone|would|option|prefer|confirm|cleared|available|spare)\b/i.test(text);

      // Avoid tagging pure short questions as decisions/announcements
      const pureQuestion = isQuestion && !isExplicitAnnouncement && !isExplicitDecision && !isExplicitAction;

      if (pureQuestion) {
        if (!isQuestionResolved(allMessages, i)) {
          questions.push({
            id: `q-${msg.id}`,
            category: 'question',
            messageId: msg.id,
            sender: msg.sender,
            dateStr: msg.dateStr,
            timeStr: msg.timeStr,
            text: cleanSnippet(text, 280),
            rawText: text,
            score: 3 + (text.length > 35 ? 1 : 0),
            tags: [...foundDates.slice(0, 1), ...foundVenues.slice(0, 1)],
            supportCount: 0,
            supporters: []
          });
        }
        continue;
      }

      // Classify decision
      if (isExplicitDecision || (decScore >= threshold && decScore >= actScore - 0.5 && !isExplicitAnnouncement)) {
        decisions.push({
          id: `dec-${msg.id}`,
          category: 'decision',
          messageId: msg.id,
          sender: msg.sender,
          dateStr: msg.dateStr,
          timeStr: msg.timeStr,
          text: cleanSnippet(text, 300),
          rawText: text,
          score: decScore + (isExplicitDecision ? 2 : 0),
          tags: [...foundMoney.slice(0, 1), ...foundDates.slice(0, 1), ...foundVenues.slice(0, 1)],
          supportCount: support.count,
          supporters: support.supporters,
          priority: (isExplicitDecision || support.count >= 2) ? 'high' : 'normal'
        });
        const sp = statsBySpeaker.get(msg.sender);
        if (sp) sp.decisions++;
      }

      // Classify announcement (can coexist if a decision is also announced publicly, deduped below)
      if (isExplicitAnnouncement || (annScore >= threshold && annScore >= decScore * 0.85)) {
        // Avoid duplicating an exact decision line unless explicitly flagged as announcement
        const alreadyDecision = decisions.some((d) => d.messageId === msg.id);
        if (!alreadyDecision || isExplicitAnnouncement) {
          announcements.push({
            id: `ann-${msg.id}`,
            category: 'announcement',
            messageId: msg.id,
            sender: msg.sender,
            dateStr: msg.dateStr,
            timeStr: msg.timeStr,
            text: cleanSnippet(text, 300),
            rawText: text,
            score: annScore + (isExplicitAnnouncement ? 2.2 : 0),
            tags: [...foundDates.slice(0, 1), ...foundTimes.slice(0, 1), ...foundVenues.slice(0, 1)],
            supportCount: 0,
            supporters: [],
            priority: /\b(important|urgent|mandatory|cancelled|canceled|moved|deadline|safety)\b/i.test(text) ? 'high' : 'normal'
          });
          const sp = statsBySpeaker.get(msg.sender);
          if (sp) sp.announcements++;
        }
      }

      // Classify action item
      if (isExplicitAction || actScore >= threshold + 0.4) {
        // Skip questions like "Can someone bring..." unless explicit @mention/request
        if (text.trim().endsWith('?') && !/@[A-Za-z]/.test(text) && !/\b(can you|could you)\b/i.test(text)) {
          if (!isQuestionResolved(allMessages, i)) {
            questions.push({
              id: `q-${msg.id}`,
              category: 'question',
              messageId: msg.id,
              sender: msg.sender,
              dateStr: msg.dateStr,
              timeStr: msg.timeStr,
              text: cleanSnippet(text, 280),
              rawText: text,
              score: 2.8,
              tags: [],
              supportCount: 0,
              supporters: []
            });
          }
        } else {
          // If the same message already says "Decision: ... Rohan can you place the order..." extract the task clause!
          let actionText = text;
          const clauseMatch = text.match(/([A-Za-z@][^.?!]*\b(?:can you|could you|please)\b[^.?!]*[.?!]?)/i);
          if (decisions.some((d) => d.messageId === msg.id) && clauseMatch) {
            actionText = clauseMatch[1].trim();
          }

          const assignee = extractAssignee(actionText, msg.sender, parsed.participants);
          const dueDate = foundDates[0] ? (foundTimes[0] ? `${foundDates[0]}, ${foundTimes[0]}` : foundDates[0]) : (foundTimes[0] || '');

          actions.push({
            id: `act-${msg.id}`,
            category: 'action',
            messageId: msg.id,
            sender: msg.sender,
            assignee,
            dueDate,
            dateStr: msg.dateStr,
            timeStr: msg.timeStr,
            text: cleanSnippet(actionText, 240),
            rawText: text,
            score: actScore + (isExplicitAction ? 1.5 : 0),
            tags: dueDate ? [dueDate] : [],
            priority: /\b(today|tonight|tomorrow|urgent|asap|deadline|mandatory|before \d|by \w+)\b/i.test(actionText) ? 'high' : 'normal',
            completed: false
          });

          const spAssigned = statsBySpeaker.get(assignee);
          if (spAssigned) spAssigned.actionsAssigned++;
          const spPosted = statsBySpeaker.get(msg.sender);
          if (spPosted) spPosted.actionsPosted++;
        }
      }

      // Check secondary trailing question inside a longer message (e.g. "Can't wait! Also anyone have a spare power bank?")
      if (!pureQuestion && text.includes('?')) {
        const parts = text.split(/(?<=[.!])\s+/);
        for (const part of parts) {
          if (part.includes('?') && /\b(anyone|should we|do we|have a spare|need a|who's|cleared to)\b/i.test(part)) {
            if (!/\b(can you|could you)\b/i.test(part) && !isQuestionResolved(allMessages, i)) {
              const normPart = normalizeForDedup(part);
              if (!questions.some((q) => normalizeForDedup(q.text) === normPart)) {
                questions.push({
                  id: `q-${msg.id}-sub`,
                  category: 'question',
                  messageId: msg.id,
                  sender: msg.sender,
                  dateStr: msg.dateStr,
                  timeStr: msg.timeStr,
                  text: cleanSnippet(part, 240),
                  rawText: text,
                  score: 2.5,
                  tags: [],
                  supportCount: 0,
                  supporters: []
                });
              }
            }
          }
        }
      }
    }

    // Deduplicate & rank
    const sortByImportance = (a, b) => (b.score + (b.priority === 'high' ? 1.5 : 0)) - (a.score + (a.priority === 'high' ? 1.5 : 0));

    let rankedAnn = dedupItems(announcements).sort(sortByImportance);
    let rankedDec = dedupItems(decisions).sort(sortByImportance);
    let rankedAct = dedupItems(actions).sort(sortByImportance);
    let rankedQ = dedupItems(questions).sort(sortByImportance);

    // Apply concise cap if requested
    if (depth === 'concise') {
      rankedAnn = rankedAnn.slice(0, 4);
      rankedDec = rankedDec.slice(0, 4);
      rankedAct = rankedAct.slice(0, 5);
      rankedQ = rankedQ.slice(0, 3);
    }

    const totalInsights = rankedAnn.length + rankedDec.length + rankedAct.length + rankedQ.length + parsed.polls.length;
    const totalRaw = messages.length + parsed.systemEvents.length + parsed.omittedMedia.length;
    const noiseFilteredPct = totalRaw > 0
      ? Math.max(0, Math.min(99, Math.round((1 - (totalInsights / totalRaw)) * 100)))
      : 0;

    let dateSpanText = '';
    if (parsed.dateRange) {
      dateSpanText = parsed.dateRange.startLabel === parsed.dateRange.endLabel
        ? parsed.dateRange.startLabel
        : `${parsed.dateRange.startLabel} – ${parsed.dateRange.endLabel}`;
    }

    const schedule = {
      dates: [...datesMap.values()],
      venues: [...venuesMap.values()],
      money: [...moneyMap.values()]
    };

    const topics = clusterTopics(messages);
    const speakerStats = [...statsBySpeaker.values()].sort((a, b) => b.messages - a.messages);

    const tldr = buildExecutiveSummary(
      { clubName, messageCount: messages.length, participantCount: parsed.participants.length, dateSpanText },
      rankedAnn,
      rankedDec,
      rankedAct,
      rankedQ,
      schedule,
      parsed.polls
    );

    return {
      meta: {
        clubName,
        formatLabel: parsed.formatLabel,
        dateSpanText,
        depth,
        speakerFilter,
        messageCount: messages.length,
        totalRawCount: totalRaw,
        systemFiltered: parsed.systemEvents.length,
        mediaFiltered: parsed.omittedMedia.length,
        participantCount: parsed.participants.length,
        insightCount: totalInsights,
        noiseFilteredPct,
        generatedAt: new Date().toISOString()
      },
      tldr,
      announcements: rankedAnn,
      decisions: rankedDec,
      actions: rankedAct,
      questions: rankedQ,
      polls: parsed.polls,
      links,
      schedule,
      topics,
      speakerStats,
      allMessages,
      indexById,
      msgById
    };
  }

  function dedupItems(list) {
    const out = [];
    const seen = new Set();
    for (const item of list) {
      const k = normalizeForDedup(item.text);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(item);
    }
    return out;
  }

  global.ThreadBriefSummarizer = {
    summarize,
    cleanSnippet
  };
})(window);
