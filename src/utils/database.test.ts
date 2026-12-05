import { describe, expect, it } from 'vitest';

import { toPgPoolConfig } from './database';

const CA = '-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----';

describe('toPgPoolConfig', () => {
  it('passes the URL through when there is no CA', () => {
    const url =
      'postgresql://app:app@db:5432/app?schema=public&sslmode=require';

    expect(toPgPoolConfig({ url })).toEqual({ connectionString: url });
  });

  it('verifies the server against the CA and drops SSL params from the URL', () => {
    const config = toPgPoolConfig({
      url: 'postgresql://app:app@db:5432/app?schema=public&sslmode=require&sslrootcert=/x.pem',
      caCert: CA,
    });

    expect(config).toEqual({
      connectionString: 'postgresql://app:app@db:5432/app?schema=public',
      ssl: { ca: CA, rejectUnauthorized: true },
    });
  });
});
