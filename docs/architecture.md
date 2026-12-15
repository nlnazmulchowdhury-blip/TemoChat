# System Architecture — Standalone AI SaaS Platform

## 1. Overview

Standalone AI SaaS Platform is a multi-tenant AI customer support SaaS. It runs independently of any single store. Many businesses (tenants) connect their stores through secure APIs and webhooks.

Two audiences:
- Internal: our own e-commerce business.
- External: other businesses paying monthly or yearly subscriptions.

## 2. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Client Layer                            │
│  Next.js Web App (Business Dashboard, Super Admin)          │
│  Website Chat Widget (embeddable JS)                         │
└──────────────┬──────────────────────────────┬───────────────┘
               │ HTTPS / WSS                  │ HTTPS
┌──────────────▼──────────────┐   ┌──────────▼──────────────┐
│   NestJS API (modular)      │   │  Widget Gateway         │
│   - Auth, Workspace, RBAC   │   │  - session, domain check│
│   - Inbox, Contacts, Agents │   └──────────┬──────────────┘
│   - Knowledge, Automation    │              │
│   - Integrations, Billing   │              │
└──────┬──────────┬───────────┘              │
       │          │                          │
┌──────▼──┐  ┌────▼────┐  ┌──────────────┐  │
│ MongoDB │  │ Redis   │  │ Cloudinary/S3│  │
│ Atlas   │  │ BullMQ  │  │ (files)      │  │
│ +Vector │  └────┬────┘  └──────────────┘  │
└──────┬──┘       │                          │
       │          │                          │
       └──────┬───┴──────────────────────────┘
              │
┌─────────────▼─────────────┐
│ AI Engine                 │
│ - aistudio.google.com API │
│ - RAG via Atlas Vector    │
│ - Tool calling (checked)  │
│ - Token/cost tracking     │
└───────────────────────────┘
```

## 3. Deployment Model

- Frontend: Next.js (Vercel or Cloudflare).
- Backend: NestJS (Node.js) on a container host (Docker).
- Database: MongoDB Atlas (shared cluster, DB per tenant logical via workspaceId).
- Cache/Queue: Redis (managed).
- Storage: Cloudinary or S3-compatible.
- Realtime: Socket.IO on the NestJS process (or separate gateway later).

## 4. Modular Monolith

One NestJS app with clear modules. Each module owns its controllers, services, DTOs, entities. Modules talk through service interfaces, not direct DB access across boundaries.

Modules (Phase 1 scope marked):
- auth (Phase 1)
- users (Phase 1)
- workspaces (Phase 1)
- members (Phase 1)
- roles (Phase 1)
- audit (Phase 1, basic)
- super-admin (Phase 1, layout only)
- dashboard (Phase 1, layout only)

Later modules: inbox, contacts, agents, knowledge, automation, integrations, billing, widget, ai-engine.

## 5. Multi-Tenant Isolation

- Every business resource has a `workspaceId` field.
- Auth middleware resolves the current user and their workspace memberships.
- Every query filters by `workspaceId` from the verified membership, never from request body/query.
- Super admin can cross tenants only through a separate, audited admin context.
- MongoDB compound indexes start with `workspaceId`.

## 6. Request Flow

1. Client sends request with session token (cookie or bearer).
2. Auth guard validates token, loads user.
3. Workspace guard checks membership + role for the target workspace.
4. Controller calls service with a verified `workspaceId`.
5. Service queries DB scoped by `workspaceId`.
6. Response returned; audit log written for sensitive actions.

## 7. Realtime Flow

- Socket.IO namespaces per workspace.
- Client joins room `workspace:{id}` after auth.
- Events: new message, typing, assignment, takeover, AI resume.
- Server pushes only to members of that workspace.

## 8. Background Jobs (BullMQ)

- Queue types: email, webhook delivery, knowledge ingestion, automation, billing.
- Each job carries `workspaceId`.
- Retries with backoff; dead-letter queue; execution logs.

## 9. AI Engine Flow

1. Incoming customer message saved.
2. If conversation state is AI: build context (history + RAG chunks).
3. Call aistudio.google.com API with workspace system prompt + tools.
4. Run tool calls with permission checks.
5. Save assistant message; log tokens/cost.
6. Emit realtime event.
7. On handover trigger: set state to human, notify team.

## 10. Key Non-Functional Requirements

- Strict tenant isolation.
- RBAC on every endpoint.
- Rate limiting per IP and per workspace.
- Audit logging.
- Input validation on server (shared Zod schemas).
- Prompt injection defenses (sanitize user input in prompts).
- Backup and recovery via Atlas.

## 11. Phase 1 Scope

Phase 1 delivers: monorepo, Next.js frontend, NestJS backend, MongoDB Atlas connection, env config, auth (register/login/logout/verify/reset/session), workspace creation + membership + roles + permissions + isolation, basic super admin and business owner dashboard layouts, initial tests, README + architecture docs.

Out of scope for Phase 1: inbox, AI engine, knowledge, billing, widget, automation, integrations.
