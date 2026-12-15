# Phase-by-Phase Implementation Plan — Standalone AI SaaS Platform

## Phase 1 — Foundation (current task)

Goal: runnable monorepo with auth, workspaces, membership, roles, permissions, isolation, basic layouts, tests, docs.

Tasks:
1. Create monorepo structure (apps/web, apps/api, packages/shared, packages/ui, packages/config).
2. Configure Next.js frontend (App Router, Tailwind, shadcn base).
3. Configure NestJS backend (TypeScript, config, validation pipe).
4. Connect MongoDB Atlas (Mongoose or native driver); health check.
5. Configure environment variables (.env.example).
6. Implement authentication:
   - Register, login, logout.
   - Email verification (token).
   - Password reset (token).
   - Session management + token rotation.
7. Implement workspace creation and membership.
8. Implement role-based permissions (owner/admin/agent/viewer).
9. Implement strict workspace data isolation (guard + scoped queries).
10. Create basic Super Admin and Business Owner dashboard layouts.
11. Add initial automated tests (auth, workspace isolation).
12. Write README and architecture documentation (this doc set).

Exit criteria: a user can register, verify email, log in, create a workspace, invite a member, assign role, and data is isolated per workspace. Tests pass.

## Phase 2 — Unified Inbox Core

- Conversations, messages, contacts.
- Realtime via Socket.IO.
- AI/human states, assignment, internal notes, tags, priority.
- Search and filtering.
- Human takeover and AI resume (stubs for AI).
Exit: inbox usable with manual messages.

## Phase 3 — AI Engine

- aistudio.google.com integration.
- Workspace system prompts, model config.
- Conversation context, RAG retrieval.
- Tool calling with permission checks.
- Response logging, token/cost tracking.
- Human handover triggers.
Exit: AI replies in inbox with RAG.

## Phase 4 — Knowledge Base

- PDF/DOCX/TXT uploads, FAQ, URL ingestion.
- Text extraction, chunking, embedding.
- Atlas Vector Search, workspace-filtered retrieval.
- Versioning, sync status, error reporting.
Exit: knowledge usable by AI engine.

## Phase 5 — Website Chat Widget

- Public widget ID, session creation, domain allowlist.
- Branding, typing, history, human support option.
Exit: embeddable widget works.

## Phase 6 — E-commerce Integration

- Secure integration layer, product/order/inventory lookup.
- Read/write separation, confirmation for sensitive actions.
Exit: store connected, AI can look up orders.

## Phase 7 — Automation

- Trigger/action engine, conditions, delays.
- Background execution, retries, failure handling, logs, dedup.
Exit: workflows run reliably.

## Phase 8 — Subscription and Billing

- Plans, trials, upgrades/downgrades.
- Payment provider interfaces (Bangladesh gateways).
- Invoices, renewal, failed payment handling.
Exit: billing functional.

## Phase 9 — Super Admin Full

- Workspace management, subscription management, usage/cost monitoring, global settings, audit logs, system health.

## Phase 10 — Hardening

- Security audit, performance, backups, docs, tests, launch checklist.

## Approval Gate

Phase 1 implementation starts only after approval of this plan and the other docs in /docs.
