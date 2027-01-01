# ChatBrace

AI chatbots for business websites, live at **[chatbrace.crashlift.com](https://chatbrace.crashlift.com)**. A business adds its own knowledge, picks a chat design and puts the bot on its site with one script tag.

![ChatBrace home page](screenshot.jpg)

## What it does

- **Chat widget:** a small embeddable script that loads each design as JSON
- **Knowledge base:** answers come from what the business provides
- **Plans and billing:** message quotas, usage tracking and Paystack checkout
- **Dashboard:** bots, conversations, analytics and settings
- **Background worker:** scheduled jobs and mail

## How it is built

**Next.js 16**, **React 19**, **TypeScript**, **PostgreSQL** with Drizzle and **Redis**. Model requests go through the server, so the provider key never reaches the browser.

| Path | Contents |
|---|---|
| `src/app/` | Pages and API routes |
| `src/lib/` | Chat, billing, plans and access checks |
| `widget/` | The embeddable widget |
| `worker/` | Background jobs |
| `drizzle/` | Database migrations |
| `tests/` | Unit and integration tests |

## Running it

```bash
npm install
docker compose up -d db redis
cp .env.example .env.local    # then fill in the blanks
npm run db:migrate
npm run dev
npm test
```

## About this copy

This public version includes six of the chat designs. The rest, along with stock photos and deployment files, are left out.

## Rights

Shared as a portfolio piece. The code and brand are not licensed for reuse.
