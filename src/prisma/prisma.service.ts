import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';

import { Env } from '@/env';
import { PrismaClient } from '@/generated/prisma/client';
import { toPgPoolConfig } from '@/utils/database';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService<Env, true>) {
    super({
      adapter: new PrismaPg(
        toPgPoolConfig({
          url: config.get('DATABASE_URL', { infer: true }),
          caCert: config.get('DATABASE_CA_CERT', { infer: true }),
        }),
      ),
    });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
