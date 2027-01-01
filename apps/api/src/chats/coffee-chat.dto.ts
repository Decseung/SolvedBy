import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsIn,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateIf,
} from 'class-validator';
import { Trim } from '../common/trim.decorator.js';
import { CoffeeChatMode } from '../generated/prisma/enums.js';

// 시간대가 없으면 서버가 있는 곳의 시각으로 읽혀서, 화면이 UTC로 바꿔 보낸 것만 받는다.
const UTC_MINUTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/;

export class RequestCoffeeChatDto {
  @IsEnum(CoffeeChatMode)
  mode: CoffeeChatMode;

  /** 만나서 할 때만 적는다. */
  @ValidateIf(({ mode }: RequestCoffeeChatDto) => mode === 'IN_PERSON')
  @Trim()
  @IsString()
  @Length(1, 100)
  place?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ArrayUnique()
  @Matches(UTC_MINUTE, { each: true })
  slots: string[];

  /** 화면이 만든 번호. 응답을 못 받아 다시 보내도 두 번 요청되지 않는다. */
  @IsUUID()
  clientId: string;
}

export const COFFEE_CHAT_ACTIONS = ['ACCEPT', 'DECLINE', 'CANCEL'] as const;

export class AnswerCoffeeChatDto {
  @IsIn(COFFEE_CHAT_ACTIONS)
  action: (typeof COFFEE_CHAT_ACTIONS)[number];

  /** 수락할 때 고른 시간 */
  @ValidateIf(({ action }: AnswerCoffeeChatDto) => action === 'ACCEPT')
  @Matches(UTC_MINUTE)
  slot?: string;
}
