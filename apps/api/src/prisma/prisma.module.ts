import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

// 거의 모든 기능이 DB를 쓰므로 한 번만 등록하고 어디서나 주입받게 한다.
@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class PrismaModule {}
