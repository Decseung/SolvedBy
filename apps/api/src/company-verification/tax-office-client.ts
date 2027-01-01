import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const URL_BASE = 'https://api.odcloud.kr/api/nts-businessman/v1/validate';
const TIMEOUT_MS = 10_000;

export interface BusinessInfo {
  businessNumber: string;
  officialName: string;
  representative: string;
  openedOn: string;
}

interface ValidateReply {
  data?: { valid?: string; status?: { b_stt_cd?: string } }[];
}

/** 국세청 사업자등록정보 진위확인 API (https://www.data.go.kr/data/15081808/openapi.do) */
@Injectable()
export class TaxOfficeClient {
  private readonly logger = new Logger(TaxOfficeClient.name);
  private readonly key: string | null;

  constructor(config: ConfigService) {
    const key = config.get<string>('NTS_API_KEY')?.trim();
    // 포털은 같은 키를 두 가지로 보여준다. 이미 인코딩된 키를 넣어도 두 번 바꾸지 않게 되돌린다.
    this.key = key ? (key.includes('%') ? decodeURIComponent(key) : key) : null;
    if (!key) {
      this.logger.warn('NTS_API_KEY가 없어 국세청 조회를 하지 않습니다.');
    }
  }

  get isEnabled() {
    return this.key !== null;
  }

  /** 네 정보가 국세청 기록과 모두 같은지, 지금 영업 중인지 묻는다. */
  async check(
    info: BusinessInfo,
  ): Promise<'active' | 'not_active' | 'mismatch'> {
    const reply = await this.request({
      businesses: [
        {
          b_no: info.businessNumber,
          start_dt: info.openedOn.replaceAll('-', ''),
          p_nm: info.representative,
          b_nm: info.officialName,
        },
      ],
    });
    const result = reply.data?.[0];
    if (result?.valid === '02') return 'mismatch';
    const state = result?.status?.b_stt_cd;
    if (result?.valid === '01' && state) {
      return state === '01' ? 'active' : 'not_active';
    }
    // 모르는 응답을 통과나 거절로 여기지 않는다.
    throw this.unavailable('형식이 다름');
  }

  private async request(body: object) {
    const url = `${URL_BASE}?serviceKey=${encodeURIComponent(this.key ?? '')}`;
    let response: Response;
    let reply: unknown;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      reply = response.ok ? await response.json() : null;
    } catch (error) {
      // 오류의 글에는 인증키가 든 주소가 섞일 수 있어서 종류만 남긴다.
      throw this.unavailable(error instanceof Error ? error.name : 'unknown');
    }
    if (!response.ok) throw this.unavailable(`HTTP ${response.status}`);
    if (typeof reply !== 'object' || reply === null) {
      throw this.unavailable('형식이 다름');
    }
    return reply as ValidateReply;
  }

  private unavailable(reason: string) {
    this.logger.warn(`국세청 조회 실패 (${reason})`);
    return new ServiceUnavailableException(
      '지금은 국세청에 확인할 수 없습니다. 잠시 뒤에 다시 시도해 주세요.',
    );
  }
}
