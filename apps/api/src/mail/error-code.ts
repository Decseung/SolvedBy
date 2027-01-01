/** 오류의 글에는 메일 주소가 섞일 수 있어서 코드만 남긴다. */
export function errorCode(error: unknown) {
  const { code, responseCode, syscall, errno } = (error ?? {}) as Record<
    string,
    unknown
  >;
  // syscall과 errno는 연결하다 실패했는지, 연결된 뒤 끊겼는지 알려준다.
  const parts = [code, responseCode, syscall, errno].filter(
    (part) => typeof part === 'string' || typeof part === 'number',
  );
  return parts.join(' ') || 'unknown';
}
