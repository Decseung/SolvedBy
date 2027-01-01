import { Module } from '@nestjs/common';
import { PhotoFiles } from './photo-files.js';
import {
  AdminPhotosController,
  MyPhotosController,
  PhotosController,
} from './photos.controller.js';
import { PhotosService } from './photos.service.js';

@Module({
  controllers: [PhotosController, MyPhotosController, AdminPhotosController],
  providers: [PhotoFiles, PhotosService],
})
export class PhotosModule {}
