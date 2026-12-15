# Folder Structure — Standalone AI SaaS Platform

Monorepo at `standalone-ai-saas/`.

```
standalone-ai-saas/
├── apps/
│   ├── web/                      # Next.js 16 frontend
│   │   ├── app/                  # App Router
│   │   │   ├── (auth)/           # login, register, verify, reset
│   │   │   ├── (dashboard)/      # business dashboard
│   │   │   │   └── [workspaceId]/
│   │   │   ├── (admin)/          # super admin
│   │   │   └── api/              # BFF routes (optional)
│   │   ├── components/
│   │   ├── lib/
│   │   └── package.json
│   └── api/                      # NestJS backend
│       ├── src/
│       │   ├── main.ts
│       │   ├── app.module.ts
│       │   ├── common/           # guards, filters, interceptors, pipes
│       │   ├── config/
│       │   └── modules/
│       │       ├── auth/
│       │       ├── users/
│       │       ├── workspaces/
│       │       ├── members/
│       │       ├── roles/
│       │       ├── audit/
│       │       ├── super-admin/
│       │       └── dashboard/
│       └── package.json
├── packages/
│   ├── shared/                   # types, Zod schemas, constants
│   │   ├── src/
│   │   │   ├── schemas/          # auth, workspace, ...
│   │   │   ├── types/
│   │   │   └── index.ts
│   │   └── package.json
│   ├── ui/                       # reusable React components
│   │   ├── src/
│   │   └── package.json
│   └── config/                   # eslint, tsconfig presets
│       ├── eslint/
│       ├── typescript/
│       └── package.json
├── docs/                         # planning + architecture docs
├── infra/                        # docker, compose, ci (later)
├── package.json                  # root workspace
├── pnpm-workspace.yaml           # or npm workspaces
├── turbo.json                    # optional
├── .env.example
└── README.md
```

## Module Internal Layout (NestJS)

```
modules/auth/
├── auth.module.ts
├── auth.controller.ts
├── auth.service.ts
├── dto/
├── guards/
├── strategies/
└── auth.service.spec.ts
```

## Frontend App Router Layout

- Route groups for layout separation: `(auth)`, `(dashboard)`, `(admin)`.
- Workspace-scoped routes under `[workspaceId]`.
- Shared layouts with sidebar/topbar.

## Naming Conventions

- Files: kebab-case.
- Components: PascalCase.
- Services/controllers: PascalCase class names.
- DB collections: snake_case plural.
- Env vars: UPPER_SNAKE_CASE.

## Phase 1 Deliverable Tree

Phase 1 creates the skeleton above with auth + workspaces + members + roles + audit + basic layouts. Other module folders may be empty placeholders.
