# speakinjapanese.com

A minimalist AI-powered platform for practicing Japanese translation with adaptive learning.

## Stack

- Next.js 16 with the App Router
- React 19 and TypeScript
- Tailwind CSS v4 with shadcn/ui primitives
- PostgreSQL with Prisma ORM
- OpenAI Responses API with GPT-6.1 Terra for exercises, feedback and placement
- Magic-link authentication via Resend HTTPS or SMTP

## Features

- Japanese to English and English to Japanese translation practice
- Adaptive grammar selection for signed-in learners
- Adaptive placement test and JLPT grammar tracking
- AI feedback with corrections, grammar notes, and suggestions
- Progress tracking, XP, and profile stats for authenticated users
- Separate generation and feedback quotas, with ungraded practice from a built-in library when AI is unavailable

## Translation placement

Each round has two Japanese reading prompts and two Japanese writing prompts. Start at N5 and pass three out of four to continue. N2 and N1 also require both Japanese answers to pass. Skips count as misses. The first failed round ends the test. The highest cleared round sets the starting difficulty, with N5 foundations as the fallback. These are practice recommendations, not JLPT certifications. Existing practice mastery can still advance a signed-in learner.

The placement route checks reference matches locally and batches other translations through the configured correction model once per round. For Japanese reading, only comprehension counts. English phrasing does not affect the score. For Japanese writing, both meaning and grammar must pass. The same distinction applies to practice feedback and XP. If grading is unavailable, the learner can retry without losing the round. The placement quota is separate from practice (20 rounds per hour per IP). No practice XP is awarded. Only question IDs and outcomes are synced from guest storage. Existing learners can retake placement without clearing practice history.

## Local Setup

1. Install dependencies:

```bash
npm install
```

2. Copy the example environment file and fill in your values:

```bash
cp .env.example .env
```

3. Generate the Prisma client and apply migrations:

```bash
npm run db:generate
npm run db:deploy
```

4. Start the app:

```bash
npm run dev
```

Open `http://localhost:3000`.

## Scripts

- `npm run dev` - start the local dev server
- `npm run build` - create a production build
- `npm run start` - run migrations and start the production server
- `npm test` - run regression tests
- `npm run lint` - run ESLint
- `npm run type-check` - run TypeScript without emitting files
- `npm run db:generate` - generate the Prisma client
- `npm run db:migrate` - create and apply a development migration
- `npm run db:push` - push schema changes without a migration
- `npm run db:deploy` - apply committed migrations
- `npm run db:reset` - reset the database
- `npm run db:seed` - placeholder seed script for local workflows
- `npm run db:studio` - open Prisma Studio

## Environment Variables

```env
OPENAI_API_KEY=
OPENAI_GENERATION_MODEL=gpt-6.1-terra
OPENAI_CORRECTION_MODEL=gpt-6.1-terra

# Optional alternative when OPENAI_API_KEY is empty
OPENROUTER_API_KEY=
OPENROUTER_GENERATION_MODEL=mistralai/mistral-5-nano
OPENROUTER_CORRECTION_MODEL=mistralai/mistral-5-flash

DATABASE_URL=
APP_URL=http://localhost:3000
EMAIL_SERVER_HOST=
EMAIL_SERVER_PORT=587
EMAIL_SERVER_USER=
EMAIL_SERVER_PASSWORD=
EMAIL_FROM=noreply@speakinjapanese.com
```

`APP_URL` is used to build magic-link URLs. `NEXTAUTH_URL` is still accepted as a fallback for older environments, but new setups should use `APP_URL`.

## Model routing

Set `OPENAI_API_KEY` on the server. OpenAI takes precedence when both keys are present. Generation, practice feedback and placement default to `gpt-6.1-terra` with reasoning disabled (`reasoning.effort: "none"`). Requests use strict JSON schemas and `store: false`. Incomplete responses are rejected.

`OPENAI_GENERATION_MODEL` controls generation. `OPENAI_CORRECTION_MODEL` controls both practice feedback and placement. If either setting is blank or absent, the task uses `OPENAI_MODEL` if set, then the default.

With an empty OpenAI key, `OPENROUTER_API_KEY` enables OpenRouter with structured outputs, zero data retention requested and data collection denied. A failed request never switches providers or models. Without either key, the health check reports a degraded service.

After deployment, check the provider and model IDs at `/api/health`. This checks configuration and database availability. Run the optional live evaluation below to check model access and grading.

## Live evaluation

Run `node --import tsx scripts/evaluate-placement.ts` with a server-side key in the environment. The script sends synthetic translations through the same grading path as placement and makes billable requests. It does not use learner records or write progress. Run it with each candidate model using `OPENAI_CORRECTION_MODEL` or, for OpenRouter, `OPENROUTER_CORRECTION_MODEL`. Compare false positives, false negatives and latency before switching models. The offline test suite uses mocked responses.

## Production

Railway deploys main using railway.json. Before serving traffic it runs committed migrations and checks /api/health. Set APP_URL to https://speakinjapanese.com. When EMAIL_SERVER_HOST is smtp.resend.com, EMAIL_SERVER_PASSWORD is the Resend API key and email delivery uses HTTPS. Other hosts use Nodemailer. Development without an email configuration shows the link locally.

The health endpoint probes PostgreSQL and checks configuration. Verify generation, feedback and login separately. Rate limits are per server process, with five guest or fifty signed-in requests per hour for each AI endpoint.
