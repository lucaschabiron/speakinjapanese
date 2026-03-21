# speakinjapanese.me

A minimalist AI-powered platform for practicing Japanese translation with adaptive learning.

## Stack

- Next.js 16 with the App Router
- React 19 and TypeScript
- Tailwind CSS v4 with shadcn/ui primitives
- PostgreSQL with Prisma ORM
- OpenAI Responses API for sentence generation and correction
- Custom magic-link authentication with Nodemailer

## Features

- Japanese to English and English to Japanese translation practice
- Adaptive grammar selection for signed-in learners
- Manual grammar point selection by JLPT level
- AI feedback with corrections, grammar notes, and suggestions
- Progress tracking, XP, and profile stats for authenticated users
- Anonymous and authenticated rate limits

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
EMAIL_FROM=noreply@speakinjapanese.me
```

`APP_URL` is used to build magic-link URLs. `NEXTAUTH_URL` is still accepted as a fallback for older environments, but new setups should use `APP_URL`.

Model recommendation:

- `OPENAI_GENERATION_MODEL=gpt-5.4-nano` for low-cost sentence generation
- `OPENAI_CORRECTION_MODEL=gpt-5.4-mini` for higher-quality feedback
