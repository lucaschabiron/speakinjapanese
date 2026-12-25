# speakinjapanese.com

A minimalist AI-powered platform for practicing Japanese translation with adaptive learning.

## Stack

- Next.js 16 with the App Router
- React 19 and TypeScript
- Tailwind CSS v4 with shadcn/ui primitives
- PostgreSQL with Prisma ORM
- OpenAI Responses API for sentence generation and correction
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

The placement route checks reference matches locally and batches other translations through the configured correction model once per round. Both meaning and grammar must pass. If grading is unavailable, the learner can retry without losing the round. The placement quota is separate from practice (20 rounds per hour per IP). No practice XP is awarded. Only question IDs and outcomes are synced from guest storage. Existing learners can retake placement without clearing practice history.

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
OPENAI_GENERATION_MODEL=gpt-5.4-nano
OPENAI_CORRECTION_MODEL=gpt-5.4-mini
DATABASE_URL=
APP_URL=http://localhost:3000
EMAIL_SERVER_HOST=
EMAIL_SERVER_PORT=587
EMAIL_SERVER_USER=
EMAIL_SERVER_PASSWORD=
EMAIL_FROM=noreply@speakinjapanese.com
```

`APP_URL` is used to build magic-link URLs. `NEXTAUTH_URL` is still accepted as a fallback for older environments, but new setups should use `APP_URL`.

Model recommendation:

- `OPENAI_GENERATION_MODEL=gpt-5.4-nano` for low-cost sentence generation
- `OPENAI_CORRECTION_MODEL=gpt-5.4-mini` for higher-quality feedback


## Production

Railway deploys main using railway.json. Before serving traffic it runs committed migrations and checks /api/health. Set APP_URL to https://speakinjapanese.com. When EMAIL_SERVER_HOST is smtp.resend.com, EMAIL_SERVER_PASSWORD is the Resend API key and email delivery uses HTTPS. Other hosts use Nodemailer. Development without an email configuration shows the link locally.

The health endpoint probes PostgreSQL and checks configuration. Verify generation, feedback and login separately. Rate limits are per server process, with five guest or fifty signed-in requests per hour for each AI endpoint.
