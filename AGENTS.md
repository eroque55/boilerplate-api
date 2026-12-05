# AGENTS.md

Instructions for every AI coding agent (Claude Code, Codex, Cursor, Copilot,
Gemini / Antigravity) and for people. This file is the single source of truth:
`CLAUDE.md` only imports it, and the topic rules live in `.agents/rules/`.

## Ground rules for agents

1. **Never edit this file or `.agents/rules/` to make them describe your
   code.** If a rule blocks what you are doing, stop and ask. Change the rules
   only when the person asked for that change.
2. **This is NOT the NestJS or Prisma you know.** NestJS 12 and Prisma 7
   changed a lot: Nest packages are ESM-only (this project loads them from
   CommonJS through `require(esm)`), validation uses Standard Schema instead of
   `class-validator`, and Prisma needs a driver adapter and a
   `prisma.config.ts`. Check https://docs.nestjs.com/llms.txt, the Prisma 7
   docs and the installed `.d.ts` files in `node_modules` before assuming an
   API.
3. **Verify before claiming.** Run `yarn typecheck`, `yarn lint`,
   `yarn format:check`, `yarn test`, `yarn test:e2e` and `yarn build`, and
   report the real exit codes. Never say something passes without having run
   it.
4. **Don't silence a lint rule to make a diff look clean.** Every
   `eslint-disable` must name the rule and say why after `--`; the lint fails
   otherwise. If a rule is wrong, say why and disable it deliberately.

## Project

NestJS API boilerplate. Every backend starts from a clone of this, so a mistake
here is copied into every project — prefer the correct fix over the quick one.

**Stack:** Node 24 · NestJS 12 (Express) · Prisma 7 + PostgreSQL 18 ·
Zod 4 (Standard Schema validation + OpenAPI) · JWT access tokens + rotating
refresh tokens · argon2 · pino · Vitest 5 + Supertest

## Commands

```bash
yarn db:migrate     # create/apply a migration in development (local Postgres 18)
yarn db:seed        # create the first admin
yarn dev            # dev server with watch (http://localhost:3333, docs at /docs)
yarn build          # nest build (SWC + type check)
yarn typecheck      # tsc --noEmit
yarn lint           # ESLint, fails on any warning (--max-warnings 0)
yarn lint:fix
yarn format         # Prettier
yarn format:check
yarn test           # unit tests (Vitest)
yarn test:e2e       # e2e tests against a real Postgres (<db>_test)
yarn db:deploy      # apply pending migrations (production deploy)
```

Development and e2e use a PostgreSQL 18 installed on the
machine (on Windows, the `postgresql-x64-18` service) with a role `app` that
has `CREATEDB` and owns the database `app`; the README has the commands. CI
gets Postgres from a `services:` container in GitHub Actions. Production runs
under pm2 on a VM: `docs/deploy.md`.

A pre-commit hook runs ESLint and Prettier on the staged files and then
`yarn typecheck`. CI runs the full set on every push and PR.

## Read before acting

These files carry decisions already made. Read the relevant one **before**
writing code in that area, not after something breaks.

| Before you                                         | Read                       |
| -------------------------------------------------- | -------------------------- |
| Write or change any test                           | `.agents/rules/testing.md` |
| Touch auth, tokens, guards or the refresh rotation | `.agents/rules/gotchas.md` |
| Touch error handling or the response shape         | `.agents/rules/gotchas.md` |
| Change `schema.prisma` or anything Prisma          | `.agents/rules/gotchas.md` |
| Open a database connection or add a queue/worker   | `.agents/rules/gotchas.md` |
| Change the deploy                                  | `docs/deploy.md`           |
| Add, remove or bump a dependency                   | `.agents/rules/gotchas.md` |
| Write a commit message or open a PR                | `CONTRIBUTING.md`          |

## Non-negotiables

1. **Every error is RFC 9457 Problem Details.** Throw Nest's `HttpException`
   subclasses with a pt-BR message; never build an error response by hand.
2. **Routes are private by default.** Opt out with `@Public()`, deliberately.
3. **Never return `passwordHash`.** Read users through `publicUserSelect`.
4. **Controllers handle HTTP only.** Business rules and Prisma live in services.
5. **English in code, Portuguese only in strings the client shows the user**
   (error `detail`, validation messages).

## Enforced by the linter

These fail `yarn lint`, so the error message is your guide. They are listed so
you know the reason before you hit them.

| Rule                                                              | Lint rule                           |
| ----------------------------------------------------------------- | ----------------------------------- |
| No `z` from `zod`, nothing from `@prisma/client`                  | `no-restricted-imports`             |
| No relative import 3+ levels deep                                 | `no-restricted-imports`             |
| Controllers never import `PrismaService` or the Prisma client     | `no-restricted-imports`             |
| `utils/` imports no Nest and no Prisma                            | `no-restricted-imports`             |
| `common/`, `utils/`, `config/`, `prisma/` never import `modules/` | `import-x/no-restricted-paths`      |
| No `res.status(…).json(…)` in modules                             | `no-restricted-syntax`              |
| No file over 300 lines (tests excluded)                           | `max-lines`                         |
| `eslint-disable` names the rule and gives a reason                | `local/require-disable-description` |
| No import cycles                                                  | `import-x/no-cycle`                 |
| Zero warnings                                                     | `--max-warnings 0`                  |

The linter cannot judge everything: read "Layering" below even when the lint
is green.

## Architecture

### Folder map

```
prisma/
  schema.prisma       Database schema (source of truth for tables)
  migrations/         SQL migrations, committed. Never edit an applied one.
  seed.ts             Creates the first admin (`yarn db:seed`)
src/
  main.ts             Bootstrap: logger, trust proxy, Swagger, listen
  app.setup.ts        helmet, CORS, versioning, shutdown hooks. Shared with e2e.
  app.module.ts       Root module + global pipe, filter and guards
  env.ts              Fail-fast environment validation (Zod), DB URLs + CA
  common/             Cross-cutting pieces with no domain knowledge
    exceptions/       ValidationException (422 with field errors)
    filters/          ProblemDetailsFilter (every error → RFC 9457)
    pipes/            Global Standard Schema validation pipe
    schemas/          Pagination + ProblemDetails schemas
  config/             Logger and Swagger setup
  constants/          App metadata
  generated/prisma/   Generated Prisma client. Gitignored, never edited.
  modules/            One folder per domain (feature module)
    auth/             Register, login, refresh, logout + guards/decorators
    users/            /users/me and the admin user list
    health/           Liveness and readiness probes
  prisma/             PrismaService (the client, injectable) + global module
  utils/              Pure helpers. No Nest, no Prisma. (`database.ts`: pg pool config)
  validation/         Zod configured with pt-BR messages
test/                 E2E tests + helpers (real HTTP, real Postgres)
docs/                 Deploy guide (pm2 on a VM) + example deploy workflow
```

### Layering

Dependencies point **downward only**:

```
controller  →  service  →  PrismaService
     ↘ schemas (Zod)  ↙
```

- **Controllers** handle HTTP only: route, status code, validation schema,
  OpenAPI decorators. No business rules, no Prisma.
- **Services** hold the business rules and talk to Prisma. They throw
  `HttpException` subclasses with pt-BR messages.
- **Schemas** (`*.schemas.ts`) are Zod objects. They validate input **and**
  generate the OpenAPI document; a TypeScript type is inferred from each.
- A module uses another module's service only through that module's
  `exports`, never by importing its file into its own `providers`.

`import-x/no-cycle` is an ESLint **error**. `common/` and `utils/` never import
from `modules/`.

### Request lifecycle

```
helmet/CORS → pino-http (request id) → ThrottlerGuard → AccessTokenGuard
  → RolesGuard → validation pipe → controller → service
  → (any exception) → ProblemDetailsFilter
```

The guards, pipe and filter are registered once in `app.module.ts` as
`APP_GUARD`/`APP_PIPE`/`APP_FILTER`. Guards run in the order listed there.

### API conventions

| Topic          | Rule                                                                 |
| -------------- | -------------------------------------------------------------------- |
| Versioning     | URI: `/v1/...` (default). Health is version-neutral (`/health/...`). |
| Naming         | Plural nouns (`/users`), `me` for the current user, camelCase JSON   |
| IDs            | UUID v7 (time-ordered, safe to expose)                               |
| Dates          | ISO 8601 strings in UTC                                              |
| Validation     | 422 with `errors: [{ pointer, detail }]`                             |
| Errors         | RFC 9457 `application/problem+json`                                  |
| Lists          | `{ data: [], meta: { page, pageSize, pageCount, total } }`           |
| Single objects | Returned as-is, no envelope                                          |
| Auth           | `Authorization: Bearer <accessToken>`                                |
| Docs           | Swagger UI at `/docs`, JSON at `/docs/openapi.json` (not in prod)    |

### Where to add things

| Adding                       | Goes in                                                         |
| ---------------------------- | --------------------------------------------------------------- |
| A domain (e.g. orders)       | `src/modules/orders/` with module, controller, service, schemas |
| An endpoint                  | Controller method + Zod schema in the module's `*.schemas.ts`   |
| A table or column            | `prisma/schema.prisma`, then `yarn db:migrate --name <change>`  |
| An env variable              | `src/env.ts` **and** `.env.example`                             |
| A new database connection    | `toPgPoolConfig` from `@/utils/database` (keeps the CA/SSL)     |
| A cross-cutting guard/filter | `src/common/`, registered in `app.module.ts`                    |
| A pure helper                | `src/utils/`                                                    |

`nest g resource orders` scaffolds a module, but it writes `class-validator`
DTOs. Replace them with Zod schemas before committing.

## Conventions

### Hard rules

Breaking any of these either fails the lint or breaks the app.

#### Imports the linter blocks

| Never import                                | Import instead                                      |
| ------------------------------------------- | --------------------------------------------------- |
| `z` from `zod`                              | `@/validation/zod` (configured with pt-BR messages) |
| anything from `@prisma/client`              | `@/generated/prisma/client` (the generated client)  |
| Relative paths 3+ levels deep (`../../../`) | The `@/` alias                                      |

#### Types in decorated signatures use `import type`

With `isolatedModules` + `emitDecoratorMetadata`, a type used in a controller
method parameter must be imported with `type`:

```ts
import { LoginSchema, type TLoginInput } from './auth.schemas';
```

`tsc` fails otherwise (TS1272). Classes injected through the constructor are
the opposite: they must be **value** imports, or Nest cannot resolve them.

#### Validation lives in the parameter decorator

```ts
@Post('login')
login(@Body({ schema: LoginSchema }) body: TLoginInput) {}

@Get()
list(@Query({ schema: PaginationQuerySchema }) query: TPaginationQuery) {}
```

The global pipe validates against `schema` and returns the parsed value
(coerced, defaults applied). Swagger reads the same schema. Give every schema
that appears in the docs a `.meta({ id: 'Name' })` so it becomes a named
component.

#### Errors

Throw Nest's exceptions with a pt-BR message the client can show as-is:

```ts
throw new ConflictException('E-mail já cadastrado');
```

The filter turns it into Problem Details. Without a message, the filter uses a
pt-BR default for the status. Never `res.status().json()` an error by hand.

#### Language

Code, comments, commits, test names, docs and file names in **English**.
Portuguese **only** for strings the client shows the user: error `detail`s and
validation messages.

### Style

- Nest classes (modules, controllers, services, guards) are classes — that is
  how DI works. Everything else is an arrow function.
- Types: `type`, not `interface`, prefixed with `T` (`TAuthUser`).
- Files: `name.kind.ts` (`auth.service.ts`, `roles.guard.ts`), as Nest does.
- Imports are auto-grouped and alphabetized by `import-x/order`. Run
  `yarn lint:fix` rather than sorting by hand.
- Don't write explanatory comments that restate the code. Comment only what
  cannot be inferred: a lint rule disabled and why, a security decision, or a
  non-obvious framework constraint.

### Promises

`@typescript-eslint/no-floating-promises` is an error. A fire-and-forget
promise must be marked with `void`.

### Intentionally unused arguments

Prefix with `_` — `no-unused-vars` runs with `argsIgnorePattern: '^_'`.

## State of the repo

All verification commands (`typecheck`, `lint`, `format:check`, `test`,
`test:e2e`, `build`) are green. Keep them that way.

`yarn lint` runs with `--max-warnings 0`, so any warning fails it. Fix the
underlying cause rather than silencing the rule.
