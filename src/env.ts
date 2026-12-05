import z from './validation/zod';

const commaSeparated = z.string().transform(value =>
  value
    .split(',')
    .map(item => item.trim())
    .filter(Boolean),
);

// A PEM in a single-line env var (CI secrets, pm2 env) carries `\n` literally.
const pemCertificate = z
  .string()
  .transform(value => value.replaceAll('\\n', '\n').trim())
  .pipe(z.string().startsWith('-----BEGIN CERTIFICATE-----'));

export const EnvSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().positive().default(3333),
    CORS_ORIGINS: commaSeparated.default([]),
    DATABASE_URL: z.url(),
    DIRECT_DATABASE_URL: z.url().optional(),
    DATABASE_CA_CERT: pemCertificate.optional(),
    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_ACCESS_EXPIRES_IN: z
      .string()
      .regex(/^\d+[smhd]$/)
      .default('15m'),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
  })
  .transform(env => ({
    ...env,
    DIRECT_DATABASE_URL: env.DIRECT_DATABASE_URL ?? env.DATABASE_URL,
  }));

export type Env = z.infer<typeof EnvSchema>;

export const validateEnv = (config: Record<string, unknown>): Env => {
  const result = EnvSchema.safeParse(config);

  if (!result.success) {
    const details = result.error.issues
      .map(issue => `  ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');

    throw new Error(`Invalid environment variables:\n${details}`);
  }

  return result.data;
};
