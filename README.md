# ExamPrep

A subscription-based web platform that helps students prepare for **Cambridge IGCSE** and **Cambridge International AS & A Level** exams.

Each subject is broken into the content sections of its Cambridge syllabus. Students:

1. **Work through the syllabus topic by topic.** Topics unlock in syllabus order.
2. **Practise exam-style questions** taken from past papers and tagged by topic.
3. **Get feedback from the mark scheme and the examiner's report** after every answer.
4. **Sit full, timed past papers** once every topic is complete. Results are broken down by syllabus topic.

## How it works

### Content model

```
Subject (e.g. 0580 Mathematics, syllabus 2025-2027, IGCSE)
 ├─ Topic        syllabus content sections, in order; this is the learning path
 └─ Component    the assessed papers (Paper 2, Paper 4 …)
      └─ PastPaper   one exam series/variant
           └─ Question → QuestionPart
                          ├─ topic            which syllabus section it assesses
                          ├─ answerType       MULTIPLE_CHOICE | NUMERIC | SHORT_TEXT | EXTENDED
                          ├─ markingPoints    the mark scheme, e.g. "M1 for …", "A1 for …"
                          └─ examinerComment  commentary from the examiner's report
```

Every question part is tagged with a syllabus topic. The same past paper question is used in two places: in **topic practice** (only the parts for that topic are shown) and in **full past paper** mode. Papers marked `questionBank` hold extra questions that feed topic practice and randomised tests but are never sat as a full paper.

### Keeping practice fresh (`src/lib/variants.ts`, `src/lib/practice-set.ts`)

So that students can't simply learn the answers:

- **Practice sets.** Each visit to a topic deals a set of 5 questions from every question on that topic, starting with ones the student hasn't tried or scored lowest on. The set lives in the URL (`?set=<seed>-<time>`), so reloading after answering shows the same set. **New set** deals another.
- **Shuffled options.** Multiple-choice options appear in a different order in each set, relabelled A–D. The mark scheme line is relabelled to match.
- **Number variants.** A numeric part can be a template whose numbers change in each set and when the student presses **Try again**. The answer and mark scheme are recalculated for the numbers shown.
- **Randomised practice tests.** Once every topic a component covers is complete, subscribers can start a timed practice test. Questions are drawn at random from that component's papers and question banks, and use shuffled options and new numbers.

Seed 0 always means "as published". Full past papers are sat exactly as published. Each answer stores the seed of the version the student saw, so it can be re-marked and reviewed later.

### Marking

- **Multiple choice** is marked automatically.
- **Numeric** answers are marked automatically, within a tolerance. They accept forms like `1,250`, `3/4`, `12 cm` and `2.4 × 10⁻³`, and calculations such as `2√3`, `5²` or `3π`, which are worked out before marking. If the final answer is wrong, the student checks their working against the mark scheme so they can still claim method marks.
- **Short text** is marked automatically when it matches an accepted answer. Otherwise it goes to self-marking.
  Subscripts and superscripts count as plain characters, so `H₂O` matches `H2O` and `Fe³⁺` matches `Fe3+`.
- **Symbol keys:** Maths, Physics and Chemistry show a row of keys under each typed answer (`src/lib/keyboards.ts`). Maths has √, powers and π; Physics has ×10ⁿ, units and Greek letters; Chemistry has subscripts, charges, arrows and state symbols.
- **Extended** written answers are self-marked: the student ticks each mark scheme point their answer meets.

After answering, the student always sees the answer, the mark scheme points and the examiner's report comment.

### Progress and unlocking (`src/lib/progress.ts`)

- A topic is **complete** when the student has answered at least 3 of its questions (or all of them, if it has fewer) with an overall score of at least 60%. The latest attempt at each question counts.
- **Paper combinations:** a subject can list the combinations of papers students may take (`routes` in the content file). 9709 offers Papers 1+2, 1+4 or 1+5 at AS Level, and 1+3+4+5 or 1+3+5+6 at A Level. IGCSE Chemistry, Physics and Mathematics offer Core and Extended tiers, and students only practise questions from their own papers. Students choose theirs when they add the subject and only see those topics and papers.
- Completing a topic unlocks the next one. Topics can be grouped into **sections** (for example one per 9709 paper), and each section unlocks independently, so students can follow the papers they are taking.
- **Full past papers** each unlock when every topic that paper assesses is complete. They require a subscription.
- **Free plan:** the first 2 topics of each section. **Subscription:** everything.

All of these thresholds are constants at the top of `src/lib/progress.ts`.

### Subscriptions

Billing uses Stripe Checkout, the Stripe customer portal and a webhook (`/api/stripe/webhook`) that keeps each user's subscription status in sync. When Stripe isn't configured in development, `DEV_FAKE_BILLING=true` lets the Subscribe button activate a plan without payment. This shortcut is always disabled in production.

### Family-only mode (`src/lib/family.ts`)

Set `FAMILY_EMAILS` to a comma-separated list of email addresses (in Vercel: Settings → Environment Variables, then redeploy) to make the site private:

- Only those addresses can create an account or log in. Anyone else is refused, and an existing account that is not on the list is treated as logged out.
- Listed accounts get full access without paying. Pricing, Upgrade links and the subscription page are hidden.
- `robots.txt` and a `noindex` tag ask search engines not to list the site.
- The footer credits Cambridge for past paper material used for private study.

Leave `FAMILY_EMAILS` unset for a public site with subscriptions.

## Tech stack

- **Next.js 15** (App Router, server actions) + **React 19** + **Tailwind CSS 4**
- **PostgreSQL** via **Prisma 6**
- Email and password authentication: bcrypt hashes and a signed, HTTP-only JWT session cookie (`jose`)
- **Stripe** for subscriptions
- **Vitest** for unit tests

## Getting started

Requirements: Node.js 20+ and PostgreSQL 14+.

```bash
npm install
cp .env.example .env            # set DATABASE_URL, DIRECT_URL and SESSION_SECRET
npm run db:setup                # create the tables and load every JSON file in /content
npm run dev                     # http://localhost:3000
```

Other commands:

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests for marking, progress rules, and validation of all content files |
| `npm run lint` | TypeScript type check |
| `npm run build` | Production build |
| `npm run content:import -- path/to/file.json` | Import specific content files |

## Deploying: Supabase (database) + Vercel (website)

Supabase hosts the PostgreSQL database. The Next.js site itself runs on Vercel, which has a free tier and works directly with GitHub.

### 1. Create the Supabase database

1. Sign up at [supabase.com](https://supabase.com) and create a **New project**. Pick a region near your students and save the database password somewhere safe.
2. Open **Connect** (top of the project dashboard) and copy two connection strings, replacing `[YOUR-PASSWORD]` with your password:
   - **Transaction pooler** (port `6543`). Add `?pgbouncer=true&connection_limit=1` to the end. This is `DATABASE_URL`.
   - **Session pooler** (port `5432`). This is `DIRECT_URL`.

The app uses its own login system, so you don't need to set up Supabase Auth.

### 2. Create the tables and load the content

Either way works:

- **From GitHub (no local setup):** in the GitHub repository, open **Settings → Secrets and variables → Actions** and add `DATABASE_URL` and `DIRECT_URL` as repository secrets. Then open **Actions → Update database → Run workflow**. After that, the workflow runs on its own whenever `main` changes the database schema or anything in `/content`.
- **From your computer:** put both strings in `.env` and run `npm run db:setup`.

### 3. Put the website on Vercel

1. Sign up at [vercel.com](https://vercel.com) with your GitHub account and **Import** this repository. Vercel detects Next.js automatically.
2. Under **Environment Variables**, add:

   | Name | Value |
   | --- | --- |
   | `DATABASE_URL` | the Supabase transaction pooler string (port 6543) |
   | `DIRECT_URL` | the Supabase session pooler string (port 5432) |
   | `SESSION_SECRET` | a long random string, e.g. from `openssl rand -base64 32` |
   | `APP_URL` | your site address, e.g. `https://exam-prep.vercel.app` |
   | `STRIPE_*` | your Stripe keys (see below) |

3. Click **Deploy**. Every push to `main` then redeploys the site.

`vercel.json` runs the site in Vercel's Mumbai region (`bom1`), next to the Supabase database (`ap-south-1`), so each database query stays local. If you move the database to another region, change it to the [matching Vercel region](https://vercel.com/docs/edge-network/regions).

`DEV_FAKE_BILLING` never works in production, so subscriptions on the live site need Stripe set up.

### Setting up Stripe

1. Create a product with a monthly and an annual recurring price. Put the price ids in `STRIPE_PRICE_MONTHLY` and `STRIPE_PRICE_ANNUAL`.
2. Set `STRIPE_SECRET_KEY`.
3. Add a webhook endpoint at `https://<your-domain>/api/stripe/webhook` for these events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated` and `customer.subscription.deleted`. Put its signing secret in `STRIPE_WEBHOOK_SECRET`.
4. For local testing: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.

## Adding content

Content lives in `/content`, one JSON file per subject syllabus. The format is defined and validated in `src/lib/content-schema.ts`. Importing is idempotent: re-importing a file updates content in place and keeps students' answers.

```jsonc
{
  "subject":    { "code": "0580", "name": "Mathematics", "qualification": "IGCSE", "syllabusYears": "2025-2027" },
  "topics":     [{ "ref": "1", "title": "Number", "summary": "…", "section": "" }],  // section is optional
  "components": [{ "ref": "4", "title": "Paper 4 (Extended, calculator)", "durationMin": 120, "totalMarks": 100 }],
  "papers": [{
    "component": "4", "series": "June 2024", "variant": "42", "title": "June 2024 Paper 42",
    "questions": [{
      "number": 1, "stem": "Shared context for all parts",
      "parts": [{
        "label": "(a)", "topic": "1", "prompt": "…", "marks": 2,
        "answerType": "NUMERIC", "correctAnswer": "2835.69", "tolerance": 0.01,
        "markingPoints": [{ "text": "M1 for 2500 × 1.032^4", "marks": 1 }, { "text": "A1 for 2835.69", "marks": 1 }],
        "examinerComment": "Common errors were …"
      }]
    }]
  }]
}
```

### Number templates

A numeric part becomes a template by adding `variables` and an `answerExpression`. In the prompt, marking points, options and examiner comment, `{name}` shows a variable and `{=expression}` shows a calculated value (evaluated with [mathjs](https://mathjs.org)):

```jsonc
{
  "prompt": "A car of mass {m} kg travels at {v} m/s. Calculate its kinetic energy.",
  "answerType": "NUMERIC",
  "variables": { "m": { "min": 800, "max": 1600, "step": 100, "value": 1200 }, "v": { "min": 10, "max": 30, "step": 1, "value": 15 } },
  "answerExpression": "0.5 * m * v^2",
  "correctAnswer": "135000",          // the answer at the published values
  "relativeTolerance": 0.005,         // accepts answers to 3 significant figures
  "markingPoints": [{ "text": "KE = ½ × {m} × {v}² = {=0.5*m*v^2} J", "marks": 2 }]
}
```

`value` is the number used in the published version. The content tests render 40 versions of every template. They check that no placeholders are left and that each version's own answer earns full marks. `python3 scripts/content_coverage.py content/<file>.json` reports how many parts each topic has on each paper route.

### Figures (diagrams, graphs and maps)

Questions and parts can include figures. Image files (SVG, PNG, JPEG or WebP) live in `public/figures/<subject code>/`, and a question or part lists them:

```jsonc
"figures": [{ "src": "0625/series-circuit.svg", "alt": "Circuit diagram: a 12 V cell in series with…", "caption": "Fig. 1" }]
```

`alt` is required: it describes the figure for students using screen readers. The content tests check that every figure file exists. The sample diagrams are original and are drawn by the scripts in `scripts/figures/` (Python with matplotlib, and RDKit for skeletal formulae), so the values in each graph match its mark scheme.

### Converting licensed Cambridge papers

Once you have permission from Cambridge, a question paper, its mark scheme and its examiner report can be converted with Claude instead of being typed in by hand. You need an `ANTHROPIC_API_KEY` in `.env`.

```bash
npm run content:convert -- \
  --subject content/igcse-0610-biology.json --component 2 --series "June 2024" --variant 22 \
  --paper 0610_s24_qp_22.pdf --mark-scheme 0610_s24_ms_22.pdf --examiner-report 0610_s24_er.pdf
```

Add `--private` for papers used only for private study (see below).

This writes a draft to `content/drafts/` and cuts each diagram, graph or map out of the question paper into `public/figures/` (Claude finds each figure's page and position; `pdftoppm` from poppler renders the page). The draft's `review` section lists anything that could not be converted, points Claude was unsure about, and validation problems. Check that each cropped figure includes its labels and nothing from neighbouring questions. Check the draft against the PDFs, then add it to the subject:

```bash
npm run content:merge -- content/drafts/0610-june-2024-22.json
npm run content:import
```

Each conversion is one Claude API request using Claude Opus 5.5. It typically costs about $1–3 per paper, depending on how many pages the three PDFs have.

### Private past papers

Papers converted with `--private` stay out of the public content:

- **Diagrams are embedded** in the draft as images (`data:image/png;base64,…`) and stored in the database, never as files in `public/figures/`, which anyone could open.
- **`content:merge` adds them to a private pack**, `content/private/<subject file>`, which holds only papers. `content/private/` and `content/drafts/` are in `.gitignore`, so they are never committed while the repository is public.
- **`content:import` adds each subject's pack** to the subject before importing. An import without the pack, such as the GitHub database workflow, leaves private papers already in the database untouched.

To load private papers into the live database, run the import from a computer that has the packs, with `DATABASE_URL` and `DIRECT_URL` pointing at Supabase (`npm run content:import`). If the repository is made private, the packs can instead be committed (remove `content/private/` from `.gitignore`) and the database workflow loads them.

The content tests (`tests/content.test.ts`) run on every file in `/content`. They check that each mark scheme covers the part's marks and that each auto-marked part accepts its own model answer.

## ⚠️ Licensing of Cambridge material

Cambridge past papers, mark schemes, examiner reports and syllabus documents are **copyright of Cambridge University Press & Assessment**. Using them in a commercial, subscription product needs **written permission or a licence from Cambridge**. Do not import real past paper content into a public or paid site until you have that permission. For private study, use [family-only mode](#family-only-mode-srclibfamilyts) and keep the papers in private packs, as described in [Private past papers](#private-past-papers).

The sample content in `/content` (IGCSE 0460 Geography, 0500 First Language English, 0580 Mathematics, 0610 Biology, 0620 Chemistry and 0625 Physics; AS Level 8021 English General Paper; AS & A Level 9701 Chemistry, 9702 Physics and 9709 Mathematics) is made of **original practice questions written in the Cambridge style**. It contains no reproduced past paper material, and the sample papers are labelled "illustrative". Topic headings follow the published syllabus structure. Check them against the current syllabus documents before launch.

The site footer states that the product is not affiliated with or endorsed by Cambridge.

## Project layout

```
content/                 subject content (JSON)
prisma/                  database schema and migrations
scripts/import-content.ts
src/
  app/                   pages: landing, auth, dashboard, subjects, practice, papers, attempts, billing
  app/api/stripe/webhook Stripe webhook
  components/            UI: answer input, feedback panel, timed exam, etc.
  lib/
    marking.ts           pure marking logic
    progress.ts          pure progress, unlocking and plan rules
    subject-progress.ts  loads a student's progress for a subject
    *-actions.ts         server actions (auth, practice, papers, billing, enrolment)
tests/                   Vitest unit tests
```

## Roadmap ideas

- **AI-assisted marking** of written answers against the mark scheme, using the Claude API, alongside self-marking
- An admin interface for content authors, and PDF-to-JSON import tooling for licensed past papers
- Images and diagrams in questions; LaTeX/maths rendering
- Spaced-repetition review of weak topics, and grade estimates using published grade thresholds
- Teacher and school accounts with class progress dashboards
- Email verification and password reset
