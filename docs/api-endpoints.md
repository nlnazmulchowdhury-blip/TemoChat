# API Endpoint Plan — Standalone AI SaaS Platform

Base URL: `/api/v1`. All responses JSON. Auth via httpOnly session cookie or bearer token.

## Conventions

- `:workspaceId` resolved from membership, not trusted from client alone.
- Errors: `{ error: { code, message } }` with HTTP status.
- Pagination: `?page=&limit=` with `{ data, total, page, limit }`.
- Validation: shared Zod schemas on server.

## Phase 1 — Auth

| Method | Path | Description |
|---|---|---|
| POST | /auth/register | Create user account |
| POST | /auth/login | Login, issue session |
| POST | /auth/logout | Revoke session |
| GET | /auth/me | Current user |
| POST | /auth/verify-email | Verify email token |
| POST | /auth/resend-verify | Resend verification email |
| POST | /auth/forgot-password | Request reset link |
| POST | /auth/reset-password | Reset with token |
| POST | /auth/refresh | Rotate session token |

## Phase 1 — Workspaces

| Method | Path | Description |
|---|---|---|
| POST | /workspaces | Create workspace |
| GET | /workspaces | List user's workspaces |
| GET | /workspaces/:id | Get workspace |
| PATCH | /workspaces/:id | Update workspace |
| DELETE | /workspaces/:id | Delete (owner only) |
| GET | /workspaces/:id/members | List members |
| POST | /workspaces/:id/members/invite | Invite member |
| PATCH | /workspaces/:id/members/:userId | Update role/status |
| DELETE | /workspaces/:id/members/:userId | Remove member |
| GET | /workspaces/:id/roles | List roles |

## Phase 1 — Super Admin (platform)

| Method | Path | Description |
|---|---|---|
| GET | /admin/overview | Platform stats |
| GET | /admin/workspaces | List all workspaces |
| GET | /admin/workspaces/:id | Workspace detail |
| PATCH | /admin/workspaces/:id/status | Suspend/activate |
| GET | /admin/audit-logs | Platform audit logs |

## Later Phases — Inbox

| Method | Path | Description |
|---|---|---|
| GET | /workspaces/:id/conversations | List conversations (filters) |
| GET | /workspaces/:id/conversations/:cid | Get conversation + messages |
| POST | /workspaces/:id/conversations/:cid/messages | Send message |
| PATCH | /workspaces/:id/conversations/:cid | Update status/assign/priority/tags |
| POST | /workspaces/:id/conversations/:cid/takeover | Human takeover |
| POST | /workspaces/:id/conversations/:cid/resume-ai | Resume AI |
| POST | /workspaces/:id/conversations/:cid/notes | Internal note |

## Later Phases — Contacts

| Method | Path | Description |
|---|---|---|
| GET | /workspaces/:id/contacts | List/search |
| GET | /workspaces/:id/contacts/:cid | Get contact |
| PATCH | /workspaces/:id/contacts/:cid | Update |

## Later Phases — Agents

| Method | Path | Description |
|---|---|---|
| GET | /workspaces/:id/agents | List |
| POST | /workspaces/:id/agents | Create |
| PATCH | /workspaces/:id/agents/:aid | Update |
| DELETE | /workspaces/:id/agents/:aid | Delete |

## Later Phases — Knowledge

| Method | Path | Description |
|---|---|---|
| POST | /workspaces/:id/knowledge/sources | Upload/ingest source |
| GET | /workspaces/:id/knowledge/sources | List |
| GET | /workspaces/:id/knowledge/sources/:sid | Status |
| DELETE | /workspaces/:id/knowledge/sources/:sid | Delete |
| POST | /workspaces/:id/knowledge/search | RAG search |

## Later Phases — Widget (public)

| Method | Path | Description |
|---|---|---|
| POST | /widget/session | Create session (domain check) |
| POST | /widget/message | Send message |
| GET | /widget/history | Conversation history |

## Later Phases — Integrations

| Method | Path | Description |
|---|---|---|
| GET | /workspaces/:id/integrations | List |
| POST | /workspaces/:id/integrations | Connect |
| DELETE | /workspaces/:id/integrations/:iid | Disconnect |
| POST | /workspaces/:id/integrations/:iid/test | Test connection |

## Later Phases — Billing

| Method | Path | Description |
|---|---|---|
| GET | /workspaces/:id/billing | Current subscription |
| POST | /workspaces/:id/billing/subscribe | Subscribe |
| POST | /workspaces/:id/billing/cancel | Cancel |
| GET | /workspaces/:id/billing/invoices | Invoice list |
| POST | /webhooks/payment | Payment provider webhook |

## Later Phases — Automation

| Method | Path | Description |
|---|---|---|
| GET | /workspaces/:id/automations | List workflows |
| POST | /workspaces/:id/automations | Create |
| PATCH | /workspaces/:id/automations/:wid | Update |
| DELETE | /workspaces/:id/automations/:wid | Delete |
| GET | /workspaces/:id/automations/:wid/executions | Execution logs |

## Webhooks (inbound)

| Method | Path | Description |
|---|---|---|
| POST | /webhooks/messenger | Messenger events |
| POST | /webhooks/whatsapp | WhatsApp events |
| POST | /webhooks/stripe (or local gateway) | Payment events |

## Realtime (Socket.IO)

Events (server → client): `message:new`, `conversation:updated`, `typing`, `assignment:changed`, `takeover`, `ai:resumed`.
Events (client → server): `join:workspace`, `typing:start`, `typing:stop`.
Auth: token in handshake; server verifies membership before joining room.
