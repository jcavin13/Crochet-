# Building a phone app directly in GitHub

A guide for one person, working mostly from a phone, who wants an app that
people can install on their phones, with GitHub as the single home for the
code and one AI agent doing the building and advising. It is written so you
can also hand it to that agent as its briefing.

It assumes the app is a Spanish-learning app. Almost everything applies to any
app; the Spanish-specific parts are in section 8.

## 1. The short answer

Build a **progressive web app (PWA)** and host it on **GitHub Pages**.

- A PWA is a website that a phone can install: it gets a home-screen icon,
  opens full screen without the browser bars, and works offline.
- GitHub Pages serves it free from a public repository. Every time you merge to
  `main`, a GitHub Action rebuilds and republishes it. There is no server to
  run and no app store review.
- People install it by opening the link and choosing **Add to Home Screen**
  (iPhone: Safari → Share → Add to Home Screen; Android: Chrome offers
  "Install app").

This is exactly how the crochet site in this repository works, minus the
install step.

Go to the app stores only when you need something a PWA cannot do (section 6).
You can add that later without rewriting the app.

## 2. What you need

| Thing | Cost | Notes |
|---|---|---|
| GitHub account and a repository | Free | Pages is free for public repositories. Private repositories need a paid GitHub plan for Pages. |
| An AI coding agent attached to the repository | Your existing plan | It writes code, runs tests, opens pull requests. |
| A phone browser | Free | To test the real thing. |
| A custom domain | Optional, ~$12/year | Otherwise the address is `yourname.github.io/repo-name/`. |

You do not need a computer, a Mac, Xcode, Android Studio or a developer
account for the PWA route.

## 3. The stack to ask for

Ask the agent for these by name. They are the common, well-documented choices,
which matters because the agent makes fewer mistakes on well-trodden ground.

- **Vite + React + TypeScript** for the app.
- **vite-plugin-pwa** for the manifest and service worker (the two things
  that make a site installable and offline-capable).
- **Vitest** for unit tests, **Playwright** for a few tests that click through
  the real app at phone size.
- **IndexedDB** (through a small library such as `idb` or Dexie) for the
  learner's progress; `localStorage` only for small settings.
- **GitHub Actions** with two workflows: one that runs checks on every pull
  request, one that builds and deploys to Pages on every push to `main`.

Things that go wrong on Pages specifically, so tell the agent up front:

- The site lives under `/repo-name/`, not `/`. Vite's `base` setting, the
  manifest's `start_url` and `scope`, and the router must all agree on it.
- Pages has no server-side routing. Use hash routes (`/#/lesson/3`) or a
  `404.html` fallback, or deep links break on refresh.
- A service worker caches aggressively. Use the plugin's update prompt
  ("New version available, reload") or people stay on an old version for days.

## 4. How to lay out the repository

```
README.md            what the app is, the live link
CLAUDE.md            standing instructions for the agent (section 5)
docs/decisions.md    decisions made, with the date and the reason
docs/issues.md       known problems and ideas, each with a status
app/                 the code
  src/core/          logic with no screen in it (scheduling, scoring, parsing)
  src/features/      one folder per screen
  public/            icons, manifest assets
content/             lessons, word lists, audio: data, not code
content/MANIFEST.csv one row per content file: source, licence, date
.github/workflows/   ci.yml and deploy.yml
```

Two rules carry most of the value:

- **Keep logic apart from screens.** The spaced-repetition schedule, answer
  checking and progress maths belong in `core/` with tests. Screens only show
  things. This is what lets an agent change the look without breaking the
  behaviour.
- **Keep content apart from code.** Lessons in data files mean you can add a
  unit without touching the app, and you can check every file's licence.

## 5. Working with the agent

### Give it standing instructions

A `CLAUDE.md` file at the top of the repository is read at the start of every
session. Put in it:

- what the app is for and who uses it, in three sentences;
- the commands to check work (`npm run typecheck`, `npm test`, `npm run build`);
- rules that never change (for example: never commit secrets; never weaken a
  test to make it pass; saved progress from old versions must still load);
- how you like to be reported to (short, plain, what is done and what is not).

### One loop, every time

1. You describe what you want in plain words.
2. The agent works on a branch, runs the checks, and shows you screenshots at
   phone size.
3. It opens a pull request. The checks run again on GitHub.
4. You say "merge". The deploy workflow publishes it. A few minutes later it is
   on your phone.

Nothing reaches users until you say merge. That one gate is what makes it safe
to let the agent work freely.

### Habits that paid off on this project

- **Write decisions down.** When you choose something, have the agent add a
  row to `docs/decisions.md`. Sessions forget; the file does not. It also stops
  the agent from re-arguing a settled point.
- **Keep an issues file.** Ask "what are the current issues?" regularly. An
  honest list of what is broken is worth more than a list of what was done.
- **Ask for pictures.** A contact sheet of screenshots shows problems that test
  results hide. Look at them on the phone you will use.
- **Demand honest reports.** Ask for "fixed / improved / not fixed" for each
  item. An agent that only reports successes is hiding something.
- **Never let a test be skipped to get a green tick.** Fix the cause or leave
  the test red and listed.
- **Protect saved data.** Give stored progress a version number from day one,
  and require a migration test whenever its shape changes. Losing a learner's
  streak is the fastest way to lose the learner.
- **Small batches.** Merge one coherent change at a time. Big batches are hard
  to look over on a phone and hard to undo.
- **Split big jobs by file ownership.** If several agents work at once, each
  owns a set of folders and reports problems in other folders instead of
  editing them.
- **Avoid needing a computer.** Anything that needs a setting changed on a
  desktop will block you on a phone. Ask the agent to prefer routes that need
  no new permissions.

### One agent or two

Using one tool to build and another to decide means the decider never sees the
real code and the builder never sees the reasons. Consolidating into one agent
that lives in the repository fixes that, because the code, the decisions file
and the issues file are all in front of it. If you want a second opinion, ask
for a review inside the same repository, so it reads the actual code.

## 6. When you need the app stores

A PWA covers: offline use, home-screen icon, full screen, audio playback,
microphone (for speaking practice), local storage, and notifications (on
iPhone only after the app is installed to the home screen, iOS 16.4 or later).

Reasons to go further:

- you want to be found by searching the App Store or Google Play;
- you want in-app purchases or subscriptions through the stores;
- you need dependable background work or reminders on iPhone;
- people you are building for will not install from a link.

Routes, cheapest first:

| Route | What it is | Cost and catches |
|---|---|---|
| Google Play via a Trusted Web Activity (Bubblewrap or PWABuilder) | Your PWA in a thin Android wrapper | $25 once. New personal accounts must run a closed test with a set number of testers for two weeks before going public; check the current rule. |
| Capacitor | Wraps the same web code as a real iOS and Android app, with access to native features | Apple Developer Program is $99 a year. iOS builds need macOS, which GitHub Actions provides as a hosted runner, so no Mac is required, but signing certificates take patience to set up. |
| React Native with Expo | A native app built from a separate codebase | A rewrite of the screens. Only worth it if the web app feels wrong on the phone. |

Apple rejects apps that are only a website in a wrapper. Offline lessons,
notifications and audio are usually enough to pass, but plan for a round of
review feedback.

Store prices and rules change; have the agent check the current official pages
before you commit to a route.

## 7. Things that bite

- **Secrets.** Everything in a Pages site is public, including any key in the
  code. If the app needs a paid service (an AI tutor, a translation service),
  the key must live on a small server-side function (Cloudflare Workers,
  Vercel or Netlify functions all have free tiers) that the app calls. Never
  put a key in the repository.
- **iPhone storage.** Safari can clear a site's data if it goes unused for
  some weeks, less so once installed to the home screen. Offer an
  export/import of progress as a file, and consider sign-in with sync later.
- **Accounts and sync.** These need a backend (Supabase and Firebase have free
  tiers). Start without them; design the progress data so sync can be added.
- **Privacy.** If you collect anything, even analytics, you need a privacy
  page, and the stores ask for one. Collecting nothing is the easy path.
- **Audio size.** Recorded audio makes the repository and the offline cache
  large. Compress it (Opus or AAC at low bitrates is fine for speech) and
  cache lessons as they are opened, not all at once.
- **Accessibility and small screens.** Ask for large tap targets, text that
  scales with the phone's setting, and a dark theme. Test with one thumb.

## 8. For a Spanish app in particular

- **Content licences.** Do not copy lessons, word lists or sentences from
  other apps, textbooks or sites. Usable sources include Tatoeba sentences
  (CC BY, attribution required per sentence), Wiktionary (CC BY-SA, which
  carries a share-alike duty), and frequency lists that state an open licence.
  Record the source and licence of every file in `content/MANIFEST.csv`. Your
  own writing is the safest content of all.
- **Speech.** The browser's built-in speech synthesis reads Spanish with no
  cost and no key; quality varies by phone, and you can pick `es-ES` or
  `es-MX` voices. Speech recognition in the browser is patchy on iPhone, so
  treat speaking exercises as optional.
- **Typing.** Accept answers without accents as "almost right" and show the
  correct form; offer on-screen buttons for á é í ó ú ñ ¿ ¡.
- **Which Spanish.** Decide early between Spain and Latin America for
  vocabulary and vosotros, write it in the decisions file, and tag content
  that differs.
- **Review scheduling.** Spaced repetition is the core of the logic. Use a
  published algorithm (SM-2 or FSRS) and test it with fixed dates so results
  are reproducible.
- **If the app's interface is in Spanish** rather than teaching it, keep all
  interface text in one translations file from the start, so a second
  language is a new file and not a rewrite.

## 9. Moving over from the current setup

1. Create an empty GitHub repository (public, if you want free Pages).
2. Get the existing code out of the app builder: download or copy every file
   it generated. Check its terms to confirm the code is yours to reuse.
3. Start an agent session on the repository and give it the files, this guide,
   and a written summary of the decisions the advising agent has made so far.
4. Ask it to audit before it builds: what the code does, what is missing, what
   it would keep, and whether to adapt it or start clean on the stack in
   section 3 and carry over the content and design.
5. First milestone: one lesson, working offline, installed on your phone from
   the Pages link. Everything after that is adding to something real.

## 10. A first message to give the agent

> This repository will hold a Spanish-learning app. Read
> `docs/guides/app-development-wisdom.md` and follow it. Set up a Vite, React
> and TypeScript PWA under `app/`, with vite-plugin-pwa, Vitest, and GitHub
> Actions that check pull requests and deploy `main` to GitHub Pages. Create
> `CLAUDE.md`, `docs/decisions.md` and `docs/issues.md`. Build one lesson of
> ten words with flashcards and a typing exercise, progress saved on the
> device with a version number, working offline. Show me screenshots at phone
> size. I work from my phone, so avoid anything that needs a setting changed
> on a computer; where that is unavoidable (turning on Pages in the repository
> settings is one such step), tell me exactly what to tap. Do not merge
> anything until I say so.

One step does need you: in the repository's **Settings → Pages**, set the
source to **GitHub Actions**. It works from a phone browser.
