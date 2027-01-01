import { escapeHtml, mailButton, mailLayout } from './mail-layout.js';

/** 운영자가 처리하기를 기다리는 것의 수 */
export interface Waiting {
  verifications: number;
  offerReports: number;
  cardReports: number;
}

/** 메일은 다른 사람이 볼 수도 있어서, 회원 이름이나 신고 내용 없이 수만 적는다. */
export function adminMail(waiting: Waiting, webOrigin: string) {
  const { verifications, offerReports, cardReports } = waiting;
  const rows = [
    ['기업 확인', verifications],
    ['오퍼 신고', offerReports],
    ['카드 신고', cardReports],
  ] as const;
  const lines = rows
    .filter(([, count]) => count > 0)
    .map(([label, count]) => `${label} ${count}건`);
  const buttons = [
    ...(verifications ? [['/admin/companies', '기업 확인 처리하기']] : []),
    ...(offerReports || cardReports
      ? [
          [
            // 카드 신고만 있으면 그 탭을 바로 연다.
            offerReports ? '/admin/reports' : '/admin/reports?kind=card',
            '신고 처리하기',
          ],
        ]
      : []),
  ].map(([path, label]) => ({
    url: new URL(path, webOrigin).toString(),
    label,
  }));
  const total = verifications + offerReports + cardReports;
  const subject = `새로 확인할 일이 있어요 (${total}건 기다리는 중)`;
  return {
    subject,
    text: [
      subject,
      lines.join('\n'),
      buttons.map(({ url, label }) => `${label}: ${url}`).join('\n'),
    ].join('\n\n'),
    html: mailLayout(
      '새로 확인할 일이 있어요',
      `<p style="margin:16px 0 0;font-size:17px;line-height:1.8;font-weight:600">${lines.map(escapeHtml).join('<br>')}</p>
${buttons.map(({ url, label }) => mailButton(url, label)).join('\n')}`,
    ),
  };
}
