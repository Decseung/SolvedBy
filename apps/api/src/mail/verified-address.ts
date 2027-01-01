/** 알림을 보낼 주소. 주인인지 확인한 것 중에서 로그인 이메일을 먼저 쓴다. */
export function verifiedAddress(
  user: { email: string | null; verifiedEmails: { email: string }[] } | null,
) {
  const verified = user?.verifiedEmails.map(({ email }) => email) ?? [];
  return verified.find((email) => email === user?.email) ?? verified[0];
}
