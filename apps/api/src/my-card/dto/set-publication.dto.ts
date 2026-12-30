import { IsBoolean } from 'class-validator';

export class SetPublicationDto {
  @IsBoolean()
  isPublished: boolean;
}
