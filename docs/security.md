# Security Plan — Standalone AI SaaS Platform

## 1. Authentication

- Passwords hashed with bcrypt (cost >= 12).
- Sessions: httpOnly, Secure, SameSite cookie; short-lived access token + rotating refresh token.
- Email verification required before full access.
- Password reset tokens: single-use, time-limited (1 hour), hashed in DB.
- Brute-force protection: rate limit login attempts per IP and per email.

## 2. Authorization

- RBAC: roles (owner, admin, agent, viewer) with permission arrays.
- Workspace membership verified on every request via guard.
- Never trust `workspaceId` from client; resolve from membership.
- Super admin endpoints separate, require `isSuperAdmin` flag on user.
- AI tool calls checked against role permissions.

## 3. Tenant Isolation

- All business collections include `workspaceId`.
- Queries always filter by verified `workspaceId`.
- Compound indexes lead with `workspaceId`.
- No cross-tenant joins in application code.
- Super admin cross-tenant access audited.

## 4. Secrets and Keys

- API keys and integration credentials encrypted at rest (AES-256-GCM, key from env/KMS).
- Secrets never returned in API responses (only prefix/masked).
- Webhook secrets verified via HMAC signature.
- No secrets in frontend bundle.

## 5. Input Validation

- All input validated server-side with shared Zod schemas.
- Sanitize HTML/text; reject oversized payloads.
- File uploads: type + size validation, virus scan optional, store in Cloudinary/S3.

## 6. Rate Limiting

- Per IP: global (e.g., 100 req/min).
- Per workspace: API calls (e.g., 1000 req/min).
- AI endpoints: per workspace token budget.
- Widget: per session + per IP.

## 7. Prompt Injection Defenses

- User content wrapped in delimiters; system prompt instructs to ignore injected instructions.
- Tool results treated as data, not instructions.
- Validate tool call arguments against schema.
- Log suspicious patterns.

## 8. Audit Logging

- Log: login/logout, workspace changes, member changes, integration connect/disconnect, billing changes, super admin actions, AI tool calls.
- Include actor, action, target, IP, timestamp.

## 9. Data Protection

- TLS everywhere.
- MongoDB Atlas encryption at rest.
- Backups: Atlas automated + periodic exports.
- Least-privilege DB users.

## 10. File and Storage

- Validate MIME type and size.
- Generate unique storage keys; no user-controlled paths.
- Signed URLs for private files.

## 11. Webhook Security

- Verify signature (HMAC) on inbound webhooks.
- Idempotency via event ID dedup.
- Reject if secret missing (503), never assume.

## 12. Monitoring and Incident Response

- Sentry for errors.
- Structured logs without secrets/PII.
- Health checks for DB, Redis, AI provider.
- Alert on failed jobs, auth anomalies.
