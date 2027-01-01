export const PROVIDERS = {
  kakao: "카카오",
  google: "Google",
  github: "GitHub",
} as const;

export type Provider = keyof typeof PROVIDERS;

export const isProvider = (value: unknown): value is Provider =>
  typeof value === "string" && Object.hasOwn(PROVIDERS, value);

// 색, 로고, 문구는 각 회사의 로그인 버튼 안내를 따른다. 카카오는 문구가 "카카오 로그인"으로, 모서리가 12px로 정해져 있다.
const STYLES: Record<Provider, string> = {
  kakao: "bg-[#fee500] text-black/85",
  google:
    "bg-white text-[#1f1f1f] ring-1 ring-[#747775] ring-inset hover:bg-[#f2f2f2]",
  github: "bg-[#1f2328] text-white hover:bg-black",
};

const RETURNING = "solvedby:oauth";

/** 소셜 로그인을 마치고 돌아온 길이면 true. 한 번 읽으면 지운다. */
export function takeReturning() {
  try {
    const returning = sessionStorage.getItem(RETURNING) !== null;
    sessionStorage.removeItem(RETURNING);
    return returning;
  } catch {
    return false;
  }
}

function markLeaving() {
  try {
    sessionStorage.setItem(RETURNING, "1");
  } catch {}
}

export function SocialButtons({
  signup,
  next,
}: {
  signup: boolean;
  next: string | null;
}) {
  const query = next ? `?next=${encodeURIComponent(next)}` : "";
  const labels: Record<Provider, string> = {
    kakao: "카카오 로그인",
    google: signup ? "Google 계정으로 가입" : "Google 계정으로 로그인",
    github: signup ? "GitHub 계정으로 가입" : "GitHub 계정으로 로그인",
  };
  return (
    <div className="grid gap-2.5">
      {(Object.keys(PROVIDERS) as Provider[]).map((provider) => (
        // 미리 불러오면 로그인이 시작되므로 Link를 쓰지 않는다.
        <a
          key={provider}
          href={`/auth/oauth/${provider}${query}`}
          onClick={markLeaving}
          className={`relative flex h-[54px] items-center justify-center rounded-xl px-14 font-semibold whitespace-nowrap active:scale-[0.98] ${STYLES[provider]}`}
        >
          <ProviderLogo provider={provider} className="absolute left-5" />
          {labels[provider]}
        </a>
      ))}
    </div>
  );
}

export function ProviderLogo({
  provider,
  className = "",
}: {
  provider: Provider;
  className?: string;
}) {
  const box = `size-[22px] shrink-0 ${className}`;
  if (provider === "kakao") {
    return (
      <svg viewBox="61.5 16.5 13 13" aria-hidden="true" className={box}>
        <path
          fill="#000"
          d="M68.001 16.5225C64.4222 16.5225 61.5225 19.0037 61.5225 22.0641C61.5225 24.0312 62.7219 25.7596 64.5292 26.7423L63.9181 29.2113C63.8954 29.285 63.9132 29.364 63.9619 29.4184C63.9975 29.457 64.0461 29.478 64.0931 29.478C64.1337 29.478 64.1742 29.464 64.2082 29.4341L66.834 27.5144C67.2117 27.5723 67.6007 27.6039 67.9994 27.6039C71.5767 27.6039 74.478 25.1226 74.478 22.0623C74.478 19.002 71.5783 16.5225 68.001 16.5225Z"
        />
      </svg>
    );
  }
  if (provider === "google") {
    return (
      <svg viewBox="10 10 20 20" aria-hidden="true" className={box}>
        <path
          fill="#4285F4"
          d="M29.6 20.2273C29.6 19.5182 29.5364 18.8364 29.4182 18.1818H20V22.05H25.3818C25.15 23.3 24.4455 24.3591 23.3864 25.0682V27.5773H26.6182C28.5091 25.8364 29.6 23.2727 29.6 20.2273Z"
        />
        <path
          fill="#34A853"
          d="M20 30C22.7 30 24.9636 29.1045 26.6181 27.5773L23.3863 25.0682C22.4909 25.6682 21.3454 26.0227 20 26.0227C17.3954 26.0227 15.1909 24.2636 14.4045 21.9H11.0636V24.4909C12.7091 27.7591 16.0909 30 20 30Z"
        />
        <path
          fill="#FBBC04"
          d="M14.4045 21.9C14.2045 21.3 14.0909 20.6591 14.0909 20C14.0909 19.3409 14.2045 18.7 14.4045 18.1V15.5091H11.0636C10.3864 16.8591 10 18.3864 10 20C10 21.6136 10.3864 23.1409 11.0636 24.4909L14.4045 21.9Z"
        />
        <path
          fill="#E94235"
          d="M20 13.9773C21.4681 13.9773 22.7863 14.4818 23.8227 15.4727L26.6909 12.6045C24.9591 10.9909 22.6954 10 20 10C16.0909 10 12.7091 12.2409 11.0636 15.5091L14.4045 18.1C15.1909 15.7364 17.3954 13.9773 20 13.9773Z"
        />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="currentColor"
      className={box}
    >
      <path d="M10.226 17.284c-2.965-.36-5.054-2.493-5.054-5.256 0-1.123.404-2.336 1.078-3.144-.292-.741-.247-2.314.09-2.965.898-.112 2.111.36 2.83 1.01.853-.269 1.752-.404 2.853-.404 1.1 0 1.999.135 2.807.382.696-.629 1.932-1.1 2.83-.988.315.606.36 2.179.067 2.942.72.854 1.101 2 1.101 3.167 0 2.763-2.089 4.852-5.098 5.234.763.494 1.28 1.572 1.28 2.807v2.336c0 .674.561 1.056 1.235.786 4.066-1.55 7.255-5.615 7.255-10.646C23.5 6.188 18.334 1 11.978 1 5.62 1 .5 6.188.5 12.545c0 4.986 3.167 9.12 7.435 10.669.606.225 1.19-.18 1.19-.786V20.63a2.9 2.9 0 0 1-1.078.224c-1.483 0-2.359-.808-2.987-2.313-.247-.607-.517-.966-1.034-1.033-.27-.023-.359-.135-.359-.27 0-.27.45-.471.898-.471.652 0 1.213.404 1.797 1.235.45.651.921.943 1.483.943.561 0 .92-.202 1.437-.719.382-.381.674-.718.944-.943" />
    </svg>
  );
}
