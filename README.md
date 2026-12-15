# TemoChat — Standalone AI SaaS Platform

A multi-tenant AI customer support SaaS platform (inspired by AiPraktor).

## Tech Stack

- **Frontend**: Next.js 16 (App Router, TypeScript, Tailwind CSS 4)
- **Backend**: (planned) NestJS + MongoDB Atlas + Redis
- **Auth**: (planned) Supabase Auth
- **AI**: (planned) Google AI Studio API

## Getting Started

```bash
cd standalone-ai-saas/web
npm install
npm run dev
```

Open http://localhost:3000/dashboard to see the dashboard.

## Project Structure

```
standalone-ai-saas/
├── docs/           # Planning documents
├── web/            # Next.js frontend
│   ├── src/app/    # App Router pages
│   └── ...
├── apps/           # (planned) Additional apps
└── packages/       # (planned) Shared packages
```

## Pages

- `/login` - Login page
- `/dashboard` - Overview
- `/dashboard/inbox` - Unified inbox
- `/dashboard/products` - Products
- `/dashboard/knowledge` - Knowledge base
- And 25+ more dashboard pages (under construction)
