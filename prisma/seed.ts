import 'dotenv/config';

import { PrismaPg } from '@prisma/adapter-pg';
import * as argon2 from 'argon2';

import { validateEnv } from '@/env';
import { PrismaClient } from '@/generated/prisma/client';
import { toPgPoolConfig } from '@/utils/database';
import z, { password } from '@/validation/zod';

const SeedEnvSchema = z.object({
  SEED_ADMIN_EMAIL: z.email(),
  SEED_ADMIN_PASSWORD: password,
});

const seed = async () => {
  const env = validateEnv(process.env);
  const seedEnv = SeedEnvSchema.parse(process.env);
  const prisma = new PrismaClient({
    adapter: new PrismaPg(
      toPgPoolConfig({ url: env.DATABASE_URL, caCert: env.DATABASE_CA_CERT }),
    ),
  });

  try {
    const admin = await prisma.user.upsert({
      where: { email: seedEnv.SEED_ADMIN_EMAIL },
      update: {},
      create: {
        name: 'Admin',
        email: seedEnv.SEED_ADMIN_EMAIL,
        role: 'ADMIN',
        passwordHash: await argon2.hash(seedEnv.SEED_ADMIN_PASSWORD),
      },
    });

    console.log(`Seeded admin: ${admin.email}`);
  } finally {
    await prisma.$disconnect();
  }
};

void seed();
