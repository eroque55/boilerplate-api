---
trigger: glob
globs: '**/*.test.ts, test/**, vitest.config.mts, vitest.e2e.config.mts'
description: 'How tests are written here: unit (Vitest, mocks) vs e2e (Supertest against a real Postgres), what goes where.'
---

# Testing

Read this before writing or fixing a test.

## Two suites

| Suite | Command         | Where                   | Database                   |
| ----- | --------------- | ----------------------- | -------------------------- |
| Unit  | `yarn test`     | `src/**/*.test.ts`      | None — dependencies mocked |
| E2E   | `yarn test:e2e` | `test/**/*.e2e.test.ts` | Real Postgres, `<db>_test` |

Unit tests live **next to the code**: `auth.service.ts` → `auth.service.test.ts`.

## What goes where

- **Unit:** pure logic and branches that are awkward to reach over HTTP —
  schemas, the exception filter, a service with its collaborators mocked.
- **E2E:** anything whose correctness depends on the database or the HTTP
  pipeline — guards, validation, status codes, token rotation and reuse
  detection, Prisma queries. Prefer e2e over mocking Prisma: a mocked Prisma
  proves nothing about the query.

## Unit tests

Instantiate the class directly with mocked collaborators. No `TestingModule`
is needed for a service:

```ts
const service = new AuthService(
  usersService as unknown as UsersService,
  tokensService as unknown as TokensService,
);
```

## E2E tests

`createTestApp()` from `test/app.ts` boots the real `AppModule` with the same
setup as `main.ts` (`configureApp`) and returns `clearDatabase()`. Call it in
`beforeEach` — every test starts from an empty database.

```ts
beforeAll(async () => {
  ({ app, clearDatabase } = await createTestApp());
});
beforeEach(() => clearDatabase());
afterAll(() => app.close());
```

When you add a model, add it to `clearDatabase` (children before parents).

`test/global-setup.ts` runs `prisma migrate deploy` against `<db>_test` once
before the suite. It creates the database if needed and never drops data.
Files run sequentially (`fileParallelism: false`) because they share it.

Rate limiting is off in tests (`NODE_ENV=test`), except in
`test/rate-limit.e2e.test.ts`, which stubs `NODE_ENV` before importing the app
to check the login limit.

## Running locally

Postgres 18 must be running locally (on Windows, the `postgresql-x64-18`
service) and `DATABASE_URL` must use a role with `CREATEDB`: the global setup
creates `<db>_test` on the first run. See the README for the one-time setup.

```bash
yarn test:e2e
```
