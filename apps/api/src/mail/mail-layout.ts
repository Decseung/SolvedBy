export const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ]!,
  );

export const mailButton = (url: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:28px"><tr><td style="background:#084232;border-radius:12px">
<a href="${escapeHtml(url)}" style="display:inline-block;padding:15px 24px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none">${escapeHtml(label)}</a>
</td></tr></table>`;

/**
 * 모든 메일이 함께 쓰는 틀. content는 이미 안전하게 바꾼 HTML이어야 한다.
 * 메일 앱은 CSS 파일이나 flex를 지원하지 않는 곳이 많아서 표와 style 속성만 쓴다.
 */
export const mailLayout = (title: string, content: string) => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;background:#fff1e6">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff1e6">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:24px;font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#14181c;word-break:keep-all;overflow-wrap:anywhere">
<tr><td style="padding:32px 28px">
<p style="margin:0;font-size:16px;font-weight:700;color:#0c5b45">SolvedBy</p>
<h1 style="margin:20px 0 0;font-size:24px;line-height:1.4">${escapeHtml(title)}</h1>
${content}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
