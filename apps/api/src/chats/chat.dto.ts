import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';
import { Trim } from '../common/trim.decorator.js';

const MAX_NUMBER = 2_000_000_000;

export class SendMessageDto {
  @Trim()
  @IsString()
  @Length(1, 2000)
  text: string;

  /** 화면이 메시지마다 만든 번호. 응답을 못 받아 다시 보내도 두 번 저장되지 않는다. */
  @IsUUID()
  clientId: string;
}

/** 둘 다 없으면 가장 최근 것부터 준다. */
export class FindMessagesDto {
  /** 이 번호보다 앞의 대화 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_NUMBER)
  before?: number;

  /** 이 번호 다음의 대화. 끊겼던 동안 놓친 것을 채울 때 쓴다. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_NUMBER)
  after?: number;
}

export class ReadMessagesDto {
  @IsInt()
  @Min(1)
  @Max(MAX_NUMBER)
  number: number;
}

export class CloseChatDto {
  @IsBoolean()
  isClosed: boolean;
}
