
# БОГ ДИСЦИПЛИНЫ - Gamified Task Management

TaskQuest is a gamified task management application built with React, Express, and Telegram Web App integration.

## Features

- Task Management with gamification elements
- Telegram integration
- User achievements and rewards
- Duels system
- Virtual wallet
- Referral system

## Tech Stack

- Frontend: React + Vite + TypeScript
- Backend: Express + TypeScript
- Database: PostgreSQL with Drizzle ORM
- Real-time updates: WebSocket
- UI Components: Shadcn UI
- Styling: Tailwind CSS

## Development

To start the development server:

```bash
npm install
npm run dev
```

The application will be available at `http://0.0.0.0:5000`

## Environment Variables

Required environment variables:

- `DATABASE_URL`: PostgreSQL connection string
- `TELEGRAM_BOT_TOKEN`: Telegram bot token
- `SESSION_SECRET`: Secret for session management
- `NODE_ENV`: Development/production environment

## API Routes

- `/api/users/*`: User management endpoints
- `/api/tasks/*`: Task management endpoints
- `/api/duels/*`: Duels system endpoints
- `/api/achievements/*`: Achievement system endpoints
