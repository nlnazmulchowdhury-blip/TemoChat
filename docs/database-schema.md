# Database Schema Plan — Standalone AI SaaS Platform

Database: MongoDB Atlas. All collections use `_id` (ObjectId). Timestamps: `createdAt`, `updatedAt`.

## Core Principle

Every business-owned document includes `workspaceId: ObjectId`. Queries always filter by it. Indexes lead with `workspaceId`.

## Phase 1 Collections

### users
- `_id`, `email` (unique), `passwordHash`, `name`, `emailVerified` (bool), `emailVerifyToken`, `resetToken`, `resetTokenExpires`, `createdAt`, `updatedAt`.
- Index: `email` unique.

### workspaces
- `_id`, `name`, `slug` (unique), `ownerId` (ref users), `status` (active/suspended), `planId` (ref plans, nullable in Phase 1), `createdAt`, `updatedAt`.
- Index: `slug` unique, `ownerId`.

### workspace_members
- `_id`, `workspaceId`, `userId`, `roleId` (ref roles), `status` (active/invited/removed), `invitedBy`, `joinedAt`, `createdAt`, `updatedAt`.
- Index: `{workspaceId, userId}` unique, `{userId}`.

### roles
- `_id`, `workspaceId` (null for system roles), `name`, `permissions` (string array), `isSystem` (bool), `createdAt`, `updatedAt`.
- System roles: owner, admin, agent, viewer.
- Index: `{workspaceId, name}`.

### audit_logs
- `_id`, `workspaceId` (nullable for platform events), `actorId`, `action`, `targetType`, `targetId`, `metadata` (object), `ip`, `createdAt`.
- Index: `{workspaceId, createdAt}`, `{actorId}`.

### plans (seeded)
- `_id`, `name` (Starter/Professional/Business), `priceMonthly`, `priceYearly`, `limits` (object), `features` (string array), `isActive`, `createdAt`.

## Later Collections (documented now for planning)

### subscriptions
- `_id`, `workspaceId`, `planId`, `status`, `billingCycle`, `trialEndsAt`, `currentPeriodStart`, `currentPeriodEnd`, `paymentProvider`, `externalId`, `createdAt`, `updatedAt`.

### usage_records
- `_id`, `workspaceId`, `metric` (messages/tokens/storage), `value`, `period`, `createdAt`.
- Index: `{workspaceId, period, metric}`.

### agents
- `_id`, `workspaceId`, `name`, `systemPrompt`, `model`, `temperature`, `tools` (array), `isActive`, `createdAt`, `updatedAt`.

### conversations
- `_id`, `workspaceId`, `channel` (web/messenger/whatsapp/instagram), `contactId`, `status` (open/waiting/done), `assignedTo`, `aiEnabled` (bool), `priority`, `tags` (array), `lastMessageAt`, `createdAt`, `updatedAt`.
- Index: `{workspaceId, status, lastMessageAt}`.

### messages
- `_id`, `workspaceId`, `conversationId`, `senderType` (customer/ai/agent/system), `senderId`, `content`, `attachments` (array), `metadata`, `createdAt`.
- Index: `{workspaceId, conversationId, createdAt}`.

### contacts
- `_id`, `workspaceId`, `name`, `email`, `phone`, `channelIds` (map), `metadata`, `tags`, `leadStatus`, `createdAt`, `updatedAt`.
- Index: `{workspaceId, email}`, `{workspaceId, phone}`.

### knowledge_sources
- `_id`, `workspaceId`, `type` (pdf/docx/txt/url/faq), `name`, `url`, `status` (pending/processing/ready/error), `error`, `version`, `createdAt`, `updatedAt`.

### knowledge_chunks
- `_id`, `workspaceId`, `sourceId`, `text`, `embedding` (vector), `metadata`, `createdAt`.
- Vector index on `embedding` filtered by `workspaceId`.

### integrations
- `_id`, `workspaceId`, `type` (ecommerce), `provider`, `credentialsEncrypted`, `scopes`, `status`, `createdAt`, `updatedAt`.

### api_keys
- `_id`, `workspaceId`, `name`, `keyHash`, `prefix`, `scopes`, `expiresAt`, `lastUsedAt`, `createdAt`.

### webhooks
- `_id`, `workspaceId`, `url`, `secretEncrypted`, `events` (array), `isActive`, `createdAt`, `updatedAt`.

### automation_workflows
- `_id`, `workspaceId`, `name`, `trigger`, `conditions`, `actions` (array), `isActive`, `createdAt`, `updatedAt`.

### workflow_executions
- `_id`, `workspaceId`, `workflowId`, `status`, `startedAt`, `finishedAt`, `logs`, `error`, `dedupKey`.

### channel_accounts
- `_id`, `workspaceId`, `channel`, `externalId`, `credentialsEncrypted`, `status`, `createdAt`, `updatedAt`.

### transactions
- `_id`, `workspaceId`, `subscriptionId`, `amount`, `currency`, `status`, `provider`, `externalId`, `createdAt`.

## Retention Rules

- audit_logs: keep 1 year (configurable).
- messages: keep per plan (e.g., 12 months for Starter).
- knowledge_chunks: tied to source lifecycle.
- usage_records: aggregate monthly, raw kept 90 days.

## References

- Use ObjectId references, not embedded docs, for cross-aggregate links.
- Embed small arrays (tags, permissions) where bounded.
- Never store secrets in plain text; encrypt at rest (application-level).
