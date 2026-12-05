import type { PoolConfig } from 'pg';

// `pg` lets SSL parameters in the URL override the `ssl` object, so they are
// dropped when a CA is given; otherwise `sslmode=require` would discard it.
const URL_SSL_PARAMS = [
  'ssl',
  'sslmode',
  'sslcert',
  'sslkey',
  'sslrootcert',
  'uselibpqcompat',
];

export type TDatabaseConnection = {
  url: string;
  caCert?: string;
};

export const toPgPoolConfig = ({
  url,
  caCert,
}: TDatabaseConnection): PoolConfig => {
  if (!caCert) {
    return { connectionString: url };
  }

  const parsed = new URL(url);
  URL_SSL_PARAMS.forEach(param => parsed.searchParams.delete(param));

  return {
    connectionString: parsed.toString(),
    ssl: { ca: caCert, rejectUnauthorized: true },
  };
};
