import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createTestApp } from './app';

// The limiter is skipped when NODE_ENV is "test". The env is validated when the
// app module is imported, so this has to run before the imports above.
vi.hoisted(() => {
  vi.stubEnv('NODE_ENV', 'development');
});

describe('Rate limit (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    let clearDatabase: () => Promise<void>;
    ({ app, clearDatabase } = await createTestApp());
    await clearDatabase();
  });

  afterAll(async () => {
    await app.close();
    vi.unstubAllEnvs();
  });

  it('blocks the sixth login attempt in a minute with 429', async () => {
    const attempt = () =>
      request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: 'ana@example.com', password: 'Senha@123' });

    await Promise.all(Array.from({ length: 5 }, () => attempt().expect(401)));

    await attempt()
      .expect(429)
      .expect('Content-Type', /application\/problem\+json/)
      .expect(({ body }) => {
        expect(body.detail).toBe(
          'Muitas requisições, tente novamente em instantes',
        );
      });
  });
});
