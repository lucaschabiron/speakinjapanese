# speakinjapanese.me

A minimalist AI-powered platform for practicing Japanese translation with adaptive learning.

## Project Overview

### Core Features
- **AI-Generated Sentences**: OpenAI creates real-time sentences based on user level and focus areas
- **Adaptive Learning**: System automatically adjusts difficulty based on performance
- **Translation Practice**: JP→EN and EN→JP translation modes with intelligent correction
- **Grammar Tracking**: 40+ predefined grammar points across all JLPT levels with mastery tracking
- **Magic Link Auth**: Passwordless authentication via email links
- **Manual Grammar Selection**: Optional targeted practice on specific grammar points
- **Dark/Light Theme**: Elegant theme switching with system preference detection
- **Minimalist UI**: Clean, distraction-free interface built with shadcn/ui components

### Tech Stack
- **Framework**: Next.js 15 with TypeScript and App Router
- **Styling**: Tailwind CSS v4 with shadcn/ui components
- **Database**: PostgreSQL with Prisma ORM
- **AI**: OpenAI GPT-6.1 Terra with reasoning disabled for sentence generation, correction and placement. See [model routing](README.md#model-routing) for overrides and OpenRouter support.
- **Authentication**: Custom magic link system (no third-party auth)
- **Theme**: next-themes with system preference detection
- **Icons**: Lucide React icons
- **Deployment**: Railway with custom domain speakinjapanese.me

### User Experience Modes

#### Anonymous Users
- Immediate access to translation practice
- Basic N5-level grammar sentences
- AI feedback and corrections
- No progress tracking
- **Rate limit: 5 requests per hour**

#### Authenticated Users  
- **Seamless adaptive learning** - no manual setup required
- System learns from every translation attempt
- Difficulty automatically adjusts based on performance
- Progress tracking across 40+ grammar points
- JLPT level estimation (N5 → N1)
- Optional manual grammar point selection for targeted practice
- **Rate limit: 50 requests per hour**

## How the Progression System Works

### Automatic Adaptive Learning (Default for Authenticated Users)

#### 1. **Grammar Point Mastery Tracking**
- System tracks performance across 40+ predefined grammar points
- Each grammar point has: accuracy rate, attempt count, mastery level (0-100)
- Database stores every translation attempt with accuracy scores

#### 2. **Smart Sentence Generation**
- **70% familiar + 30% challenging**: Sentences target mostly known grammar with some new concepts
- **Weak point focus**: Prioritizes grammar points with low accuracy (<60%)
- **Appropriate difficulty**: Uses JLPT level estimation to avoid overwhelming content

#### 3. **Automatic Level Progression**
- **Overall Level (0-100)**: Calculated from average mastery across all grammar points
- **JLPT Estimation**: N5→N4→N3→N2→N1 based on mastered grammar points per level
- **Dynamic adjustment**: Level increases when maintaining 80%+ accuracy, focuses on weak areas when <60%

#### 4. **Progress Updates After Each Translation**
```typescript
// What happens after each translation:
1. Save attempt to database (original, translation, AI feedback, accuracy)
2. Update grammar mastery for each grammar point used:
   - Recalculate accuracy rate
   - Adjust mastery level (+5 if >70% accuracy, -2 if poor)
   - Update last practiced timestamp
3. Recalculate user's overall level and JLPT estimate
4. Next sentence automatically adapts to new performance data
```

### Manual Grammar Selection (Optional Override)

Users can optionally:
- Check "Manual grammar selection" 
- Choose specific grammar points by JLPT level (N5-N1)
- Filter by categories (particles, verbs, adjectives, etc.)
- Select individual points or entire levels
- System uses selected points instead of adaptive selection

### Key Features of the System

#### **Seamless Experience**
- No setup required - just start translating
- System learns your strengths/weaknesses automatically  
- Difficulty adjusts invisibly in background

#### **Intelligent Feedback**
- AI focuses on Japanese grammar understanding (not English style)
- Provides context-aware corrections and suggestions
- Tracks which specific grammar concepts need work

#### **Flexible Learning Paths**
- **Adaptive mode**: System chooses optimal grammar points
- **Manual mode**: Target specific areas you want to practice
- **Mixed approach**: Can switch between modes anytime

### Setup Instructions

1. **Install dependencies**:
```bash
npm install
```

2. **Set up environment variables**:
   - Copy `.env.example` to `.env`
   - Add your OpenAI API key
   - Configure email settings for magic links
   - Set `APP_URL` to the public app origin used in magic links

3. **Set up database**:
```bash
# Generate Prisma client
npx prisma generate

# Apply existing migrations
npm run db:deploy

# (Optional) View database in browser
npx prisma studio
```

4. **Start development server**:
```bash
npm run dev
```

5. **Test the platform**:
   - Visit http://localhost:3000
   - Try translating sentences (works without login)
   - Click "Sign In" to test magic link auth
   - Check adaptive learning by practicing multiple sentences

### Development Commands
```bash
# Development server
npm run dev

# Build for production
npm run build

# Type checking
npm run type-check

# Linting
npm run lint

# Database commands
npm run db:generate # Generate client
npm run db:push     # Update database schema without a migration
npm run db:studio   # Database GUI
npm run db:migrate  # Create migration
```

### Environment Variables
```
OPENAI_API_KEY=your_openai_key
DATABASE_URL=your_postgresql_url
APP_URL=http://localhost:3000
EMAIL_SERVER_HOST=smtp.gmail.com
EMAIL_SERVER_PORT=587
EMAIL_SERVER_USER=your_email
EMAIL_SERVER_PASSWORD=your_password
EMAIL_FROM=noreply@speakinjapanese.me
```

### Database Schema
- `users` - User accounts with email and profile data
- `user_progress` - Grammar point mastery tracking
- `practice_sessions` - Translation attempts and AI feedback
- `grammar_points` - Predefined Japanese grammar structures

### Deployment
Platform deployed on Railway with custom domain configuration pointing to speakinjapanese.me
