import { IsBoolean, IsOptional } from 'class-validator';

export class RespondOfferDto {
  @IsBoolean()
  accept: boolean;

  /** 수락하면서 희망 조건도 열지. 적지 않으면 열지 않는다. */
  @IsOptional()
  @IsBoolean()
  openPreference?: boolean;
}

export class OpenPreferenceDto {
  @IsBoolean()
  isOpen: boolean;
}
