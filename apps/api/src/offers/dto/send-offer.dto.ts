import { IsString, IsUUID, Length } from 'class-validator';
import { Trim } from '../../common/trim.decorator.js';

export class SendOfferDto {
  @IsUUID()
  candidateId: string;

  @Trim()
  @IsString()
  @Length(1, 80)
  position: string;

  @Trim()
  @IsString()
  @Length(10, 2000)
  message: string;
}
