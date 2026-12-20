# ThreadBrief — Club Group Chat Summary Studio

🔗 **Live demo:** https://sangamtripathi.github.io/Skill-Development-CIT/

A fast, privacy-first web application that turns long WhatsApp, Telegram, Discord, and Slack club group-chat threads into crisp announcements, decisions, action items, dates, polls, and open questions.


A fast, privacy-first web application that turns long WhatsApp, Telegram, Discord, and Slack club group-chat threads into crisp announcements, decisions, action items, dates, polls, and open questions.

## Features
- **100% Client-Side & Zero Setup**: No backend or API key required — runs directly by opening `index.html` in any modern browser.
- **Multi-Format Parser**: Auto-detects WhatsApp (Android & iOS), Telegram/Discord bracket timestamps, Slack headers, and plain `Name: message` logs while filtering system noise and omitted media lines.
- **Club-Aware Summarization Engine**:
  - **Key Announcements** (venue changes, reminders, deadlines, briefings, safety notes)
  - **Decisions Made** (explicit decisions + `+1` / agreement consensus detection)
  - **Action Items** (assignee & due date extraction + interactive completion checklist)
  - **Polls & Votes** (visual vote distribution & leading option)
  - **Dates, Venues, Budget & Shared Links**
  - **Open Questions** (filters out questions that were already answered)
  - **Timeline Chapters & Member Activity** (click any member to filter the whole brief)
- **Editorial Controls**: Pin important items, reclassify categories, dismiss false positives (with Undo), expand inline chat context, or jump straight to the full transcript.
- **Export & Share**: One-click **Copy for WhatsApp**, Markdown copy/download (`.md`), plain text (`.txt`), Print/Save PDF, and local History drawer (`localStorage`).
- **Optional AI Boost**: Includes a one-click cleaned LLM prompt for ChatGPT/Claude/Gemini plus an optional BYO-API key modal (Gemini or OpenAI-compatible).
- **Light & Dark Mode** with responsive mobile layout.

## Usage

1. Open the [live app](https://sangamtripathi.github.io/Skill-Development-CIT/), or open `index.html` locally.
2. Pick one of the 4 built-in club samples, paste a chat thread, or drag-and-drop a WhatsApp `.txt` export.
...

## File Structure
- `index.html` — Application shell, drawers, modals, and print footer
- `styles.css` — Design system (light/dark tokens), responsive split-pane layout, print stylesheet
- `js/samples.js` — 4 realistic sample club group-chat threads
- `js/parser.js` — Multi-format chat parser, system message filter, and poll extractor
- `js/summarizer.js` — Scoring engine, consensus detector, date/venue/money/URL extractor, topic clustering, TL;DR generator
- `js/exporters.js` — WhatsApp, Markdown, plain text, LLM prompt builders, and download/clipboard helpers
- `js/app.js` — Interactive UI state, inline editing, context inspection, saved briefs history, and optional AI enhancement
