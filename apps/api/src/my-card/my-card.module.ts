import { Module } from '@nestjs/common';
import { MyCardController } from './my-card.controller.js';
import { MyCardService } from './my-card.service.js';

@Module({ controllers: [MyCardController], providers: [MyCardService] })
export class MyCardModule {}
