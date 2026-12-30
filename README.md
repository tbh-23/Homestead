# Homestead

**A mastery-based homeschool platform for ages 5–13.**

Homestead turns an open, connected curriculum of ~1,590 micro-topics into a clear
learning path where every idea is genuinely mastered before the next begins — and
the whole experience adapts to the child. Beyond passing tests, children can
show real fluency: they work ideas out with a Socratic tutor, apply a unit in a
hands-on project, and then teach it back. It's built for a homeschooling parent
teaching one or more children.

**Live at [homestead.puter.site](https://homestead.puter.site).**

## Highlights

- **Mastery ladder** — Topics → Sections → Subjects, each gated at 90%+ so
  learning always builds on solid foundations.
- **Connected timeline** — every topic shows its prerequisites and what it
  unlocks, straight from the curriculum's dependency graph.
- **Ready-to-teach lessons** — full plans with parent notes, plus low-prep,
  printable “print & go” materials (worksheets, flashcards, and more).
- **Verified tests** — topic, section, and subject mastery tests, written and
  then independently re-solved so answers are trustworthy; digital or printable.
- **Active recall** — spaced-repetition memory cards per topic, with due reviews.
- **Spaced practice** — mastery-test questions a child misses are queued and
  resurfaced on an expanding review schedule until they stick, extending spaced
  repetition from facts to problem-solving.
- **Adaptivity** — timed challenges and parent-approved difficulty increases when
  a child excels.
- **Learner profiles** — tell Homestead how each child learns best (modality,
  pace, reading level, interests), and every AI-generated lesson, explanation,
  test and tip is personalized to them — a tutor shaped to the child.
- **Misconception detection & remediation** — after a digital test, Homestead
  works out *why* each wrong answer was wrong, surfaces recurring error patterns,
  and offers a one-tap, profile-personalized plan to fix each one.
- **Learn → Show → Prove** — a fluency tier above mastery: a **Socratic tutor**
  that asks questions instead of giving answers, **unit projects** with photo
  evidence and a topic-mapped rubric, and **"Teach me" defenses** where the child
  teaches a unit back while the parent asks from an AI question card. Pass and the
  unit is **Defended**.
- **Adaptive daily calendar** — a day-by-day plan you can reschedule, mark done,
  and add extra practice to.
- **Records & voice analysis** — log observations and record lesson conversations
  with live transcripts and AI coaching for the parent.
- **Homestead Helper** — an AI chat coach for parents, grounded in the child's
  real progress.
- **Gamified for kids** — XP, levels, collectible badges, celebration effects,
  and a colorful full-screen **Kid Mode**.
- **Commune (shared teaching)** — team up with other families in a private
  “commune,” approve and share what a child is working on for a given day, and
  cover each other's kids with a one-tap printable Day Sheet. Only the day's
  topics and an optional note are shared; each family's data stays in their own
  account.
- **Progress over time** — Insights charts each subject's cumulative mastery
  growth and test-score history, drawn as lightweight inline SVG (no libraries).
- **Year-end reports** — a printable, PDF-ready learning portfolio per child
  (mastery, attendance/instruction days, topics mastered, assessments passed,
  completed projects, defended units, records) for your own records or state
  homeschool reporting.
- **Family view** — for parents teaching several children: everyone's plan for
  today at a glance, plus a friendly sibling leaderboard.
- **Backup & restore** — export the whole account to a JSON file and restore it
  anytime, from the in-app **Data & reports** panel.
- **Installable & offline-resilient** — a Progressive Web App: install to the
  home screen, and the shell, curriculum, and fonts are cached so repeat loads
  are fast and survive a flaky connection.
- **Insights & notifications**, a **streak tracker**, and a **downloadable guide**.

## Research-Backed Evidence

Homestead is built on learning-science foundations, not ad hoc design choices.
Each one below comes with its main caveat too — the lab effect and the
classroom effect aren't always the same size.

- **Mastery learning** — requiring students to reach a high level of
  proficiency (Homestead uses 90%+) on one unit before advancing to the next
  produces large, consistent achievement gains, especially for struggling
  learners. See Kulik, Kulik & Bangert-Drowns (1990), *Effectiveness of
  Mastery Learning Programs: A Meta-Analysis*, Review of Educational
  Research — [SAGE Journals](https://journals.sagepub.com/doi/10.3102/00346543060002265).
  *Caveat:* the largest effect sizes come mostly from shorter studies using
  experimenter-made tests aligned to the intervention; effects measured with
  independent, standardized tests over full courses tend to be smaller
  (though still positive). Mastery gating also only helps if there's a real
  remediation loop behind it, not just a repeated pass/fail gate.
- **Active recall (retrieval practice)** — testing yourself on material,
  rather than re-reading or re-watching it, produces stronger and more
  durable learning than nearly every other studied technique. See Dunlosky
  et al. (2013), *Improving Students' Learning With Effective Learning
  Techniques*, Psychological Science in the Public Interest —
  [APS summary](https://www.psychologicalscience.org/publications/journals/pspi/learning-techniques.html).
  *Caveat:* the effect is strongest for material tested the same way it was
  practiced (facts, definitions, recall-type questions); it transfers less
  reliably to novel problem-solving or far-transfer tasks, which is part of
  why Homestead also spaces problem-solving retries, not just flashcards.
- **Spaced (distributed) practice** — spreading study of the same material
  over expanding intervals, instead of massing it into one session, is the
  other top-rated technique alongside testing. See Cepeda, Pashler, Vul,
  Wixted & Rohrer (2006), *Distributed Practice in Verbal Recall Tasks: A
  Review and Quantitative Synthesis*, Psychological Bulletin 132(3):
  354–380 — [author's copy](https://www.yorku.ca/ncepeda/publications/CPVWR2006.html)
  — and Hattie & Donoghue (2021), *A Meta-Analysis of Ten Learning
  Techniques*, Frontiers in Education —
  [open access](https://www.frontiersin.org/journals/education/articles/10.3389/feduc.2021.581216/full).
  Homestead's memory cards use a Leitner-style expanding schedule, and
  missed mastery-test questions are now queued for spaced retry the same
  way, extending the effect from facts to problem-solving.
  *Caveat:* the effect is less bulletproof in real classrooms than in the
  lab. A 2025 study in real primary-school settings found the retrieval
  (testing) effect held up, but the spacing-interval manipulation itself
  did not reach significance for those students — see [Retrieval practice
  enhances learning in real primary school settings, whether distributed or
  not](https://pmc.ncbi.nlm.nih.gov/articles/PMC12372469/).

## A tutor shaped to the child

Homestead closes a simple loop: **know the child → notice the error → prescribe
the fix.**

1. **Learner profile.** A quick, optional profile (how they learn, pace, reading
   level, interests) is woven into every AI prompt, so lessons, explanations,
   tests and printables are written for *this* child — down to using their
   interests in the examples.
2. **Misconception detection.** When a child misses questions on a digital test,
   Homestead classifies the *type* of error behind each one and logs recurring
   mistakes as patterns, not just "wrong answers."
3. **Targeted remediation.** For each pattern, one tap produces a plan — the
   likely root cause, the best way to re-teach it, a concrete activity, and a
   check — personalized to the child's profile. The Homestead Helper sees these
   patterns too, so its coaching stays specific.

It runs quietly in the background and keeps a family's data private — detection
and remediation use research-grounded prompting, with no cross-family data.

## Learn → Show → Prove

Passing a test shows a child can *answer* questions about something. Homestead's
optional fluency tier goes further: they can work it out, build with it, and
teach it.

1. **Learn: the Socratic tutor.** From any topic (or the **Tutor** link on the
   timeline), the child chats with a tutor that never hands over the answer. It
   asks one guiding question at a time, gives a hint when they're stuck twice, and
   pushes back with a counter-example when they're wrong. It knows their learner
   profile and open misconceptions, so it goes straight at their weak spots. Kids
   can type or tap the mic to talk, and early readers can have replies read
   aloud. When the child explains the idea in their own words and handles a
   twist, that's a **breakthrough**: the topic moves to *Practicing*. The topic
   test still certifies mastery. Errors the tutor spots join Insights → Watch
   areas.
2. **Show: unit projects.** On each unit (a timeline section), **Start a
   project** suggests three ideas built from the unit's topics and the child's
   interests (a hands-on build, a real-world project, a creative one), or shapes
   the family's own idea. Each project has milestones, a materials list, and a
   **rubric that maps back to specific topics**. Snap photos and attach files or
   notes as evidence (photos are downscaled before upload and stored privately in
   the parent's Puter account), score the rubric, add the child's reflection, and
   mark it complete.
3. **Prove: "Teach me" defenses.** The child teaches the whole unit back. The
   parent gets an AI **question card**: an opener, then a beginner question, a
   "why?", a "what if…" transfer question, and a trap that probes their known
   misconceptions. The session is recorded and transcribed while the parent taps
   live scores on four areas: **accuracy, clarity, transfer and handling
   questions** (Not yet / Getting there / Got it / Could teach it). Afterward the
   AI scores the transcript as a **second opinion**; the parent's call is final.
   Every area at "Got it" or above and the unit is **Defended**. Gaps it spots
   become misconceptions, closing the loop back to the tutor. No grown-up free?
   In **Teach Sam** mode the child teaches a confused AI classmate instead, and
   the AI scores it.

It's an optional tier above mastery and never blocks progress. Completed
projects and defended units appear on the timeline, earn XP and badges (Deep
Thinker, Maker, Teach the Class, Master Teacher), and get their own sections in
the year-end portfolio report. The report prefers a parent-led oral defense over
an AI-classmate one when both exist.

**Why it works.** Explaining material to someone else, especially answering
their questions, tends to deepen understanding more than restudying it (the
"protégé effect"; see Fiorella & Mayer (2013), *The relative benefits of
learning by teaching and teaching expectancy*, Contemporary Educational
Psychology). Meta-analyses of project-based learning also find positive effects
on achievement compared with traditional instruction (e.g. Chen & Yang (2019),
*Revisiting the effects of project-based learning on students' academic
achievement: A meta-analysis*, Educational Research Review). *Caveat:* the
biggest gains in learning-by-teaching come from actually explaining and fielding
questions, not just preparing to teach. Project-based learning results also
depend heavily on how well the project is scaffolded. That's why Homestead ties
each project's rubric to specific topics and builds probing questions into every
defense.

## Commune — shared teaching

Homeschooling parents often share teaching duties. **Commune** lets a small
group of families do that inside Homestead without giving up their privacy.

**How to use it (in the app):**

1. **Open the Commune tab** and either create a commune or join one with an
   invite code another family shares.
2. **Share a child's day.** For a day another parent is covering your child,
   choose “Share today's focus,” pick the child, the date, and the topics they
   should work on, add an optional note, and share it with the commune.
3. **Cover and teach.** When you're covering, the “Covering today” section shows
   each child shared with you. Choose **Teach** on a topic for the full lesson,
   or **Print day sheet** for one packet covering every child you have that day —
   lessons, activities, resources, and the sharing parent's note.

**What stays private:** only the topics a parent explicitly approves for that day
(plus an optional note) are ever shared. Progress, mastery, records, and
recordings never leave a family's own account. The covering parent's app rebuilds
each lesson locally from the shared topic, so *what and how to teach* is available
without ever exposing how the child is actually doing.

Commune runs on a [Puter](https://puter.com) serverless worker that stores only
commune membership and the opt-in daily cards — never any family's learning data.

## Reports, backup & offline

- **Year-end report** — open **Data & reports** (sidebar on desktop, or the
  student switcher on mobile) and choose a student to generate a printable
  portfolio. It's built only from data already in your account; use your
  browser's *Save as PDF* to keep a copy. Besides mastery, attendance and tests,
  it lists completed **projects** (with rubric scores, reflections and how much
  evidence is on file) and **defended units** (each with its four rubric scores
  and whether it was taught to a parent or the AI classmate). Many US states
  require homeschoolers to keep exactly this kind of portfolio plus an
  attendance record.
- **Backup & restore** — from the same panel, **Export** downloads the account's
  data as one JSON file, and **Restore** imports one (replacing the current
  account). All learning data (students, progress, tests, records, projects,
  defenses, tutor sessions, settings) lives in a single Puter KV record, so the
  backup is portable. Media files (voice recordings, defense audio and project
  photos/files) stay in the parent's Puter storage and aren't inside the JSON.
- **Install it** — Homestead ships a web app manifest and a service worker, so
  it can be installed to a phone/desktop home screen. The app shell, the
  curriculum data, and fonts are cached (stale-while-revalidate); Puter auth and
  data always go to the network, so account state is never stale.

## Tech

- Static front end: HTML + CSS + vanilla JavaScript (ES modules), styled with
  Tailwind (CDN). Charts are hand-rolled inline SVG — no charting library.
- Backend, auth, storage, and AI via [Puter.js](https://puter.com): learning
  data in Puter KV, recordings and project evidence in Puter FS, and AI through
  `puter.ai.chat` (GPT-4o for tests, scoring and the Socratic tutor; GPT-4o mini
  for lighter tasks).
- Voice: the browser's Web Speech API powers live transcripts, tap-to-talk in
  the tutor and Teach Sam, and read-aloud for early readers, with typing as the
  fallback where it isn't supported.
- Progressive Web App: [`src/manifest.webmanifest`](src/manifest.webmanifest) +
  a service worker ([`src/sw.js`](src/sw.js)) that serves the app shell,
  curriculum and fonts stale-while-revalidate and always sends Puter auth/data
  requests to the network.
- No build step. The site is served from the [`src/`](src) directory —
  `src/index.html` is the entry point.

## Running locally

Any static file server works, pointed at `src/`, for example:

```bash
npx serve src
# or
cd src && python3 -m http.server 8000
```

Then open the served URL. Sign in with a Puter account when prompted; each
parent's students, progress, records, recordings, projects and defenses are
stored privately in their own account.

## Deployment

Pushes to `main` deploy automatically to
[homestead.puter.site](https://homestead.puter.site) via the
[`Deploy to Puter`](.github/workflows/deploy.yml) GitHub Actions workflow, which
runs [`scripts/deploy-puter.mjs`](scripts/deploy-puter.mjs).

The script uploads `src/` to Puter hosting with its directory structure
preserved, into a fresh `release-<timestamp>` folder, then atomically re-points
the `homestead` subdomain at it (zero downtime) and prunes old releases. It uses
the [`@heyputer/puter.js`](https://www.npmjs.com/package/@heyputer/puter.js) SDK
directly rather than the Puter CLI, because the CLI flattens nested directories
(so `src/js/views/dashboard.js` would 404). You can also run it from the Actions
tab via **workflow_dispatch**.

Deployment requires a `PUTER_AUTH_TOKEN` repository secret (generate one at
`puter.com/dashboard` → **Create token**). If it's missing, the workflow fails
fast before touching the live site.

## The curriculum data

The curriculum is **not** bundled — Homestead fetches the latest data at runtime
from the open-source **Marble Skill Taxonomy**:

- https://github.com/withmarbleapp/os-taxonomy

This means the curriculum stays up to date automatically, and the app notifies
you when topics are added or removed upstream.

## Licensing

- **Application code:** MIT — see [`LICENSE`](LICENSE).
- **Curriculum data:** licensed separately by its authors (ODbL 1.0 for the
  database, CC BY-SA 4.0 for the text) and **must be attributed**. See
  [`NOTICE`](NOTICE) and [`DATA-LICENSE.md`](DATA-LICENSE.md) for details and
  obligations.

Using the taxonomy inside this app is a "produced work," so the MIT license on
the code is compatible — you only owe attribution (and share-alike if you ever
redistribute a *modified copy of the dataset itself*).

### Required attribution

> Marble Skill Taxonomy (v1) · © Generative Spark, Inc. (Marble) ·
> https://withmarble.com · licensed under ODbL 1.0 (database) and
> CC BY-SA 4.0 (content).

## Contributing

Issues and pull requests are welcome. By contributing, you agree your
contributions are licensed under the MIT License. Please don't commit copies of
the taxonomy dataset into this repository — Homestead loads it at runtime.
