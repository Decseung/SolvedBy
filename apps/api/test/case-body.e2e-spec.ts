import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { parseCaseBody } from '../src/common/case-body.js';
import { bodyOf } from './case-body.js';

const doc = (...content: unknown[]) => ({ type: 'doc', content });
const text = (value: string, ...marks: unknown[]) => ({
  type: 'text',
  text: value,
  marks,
});
const paragraph = (...content: unknown[]) => ({ type: 'paragraph', content });
const list = (...content: unknown[]) => ({
  type: 'bulletList',
  content: [{ type: 'listItem', content }],
});

describe('경험 글 검사', () => {
  it('아는 조각만 남기고 나머지 속성은 버린다', () => {
    const { content } = parseCaseBody(
      doc(
        {
          type: 'heading',
          attrs: { level: 1, onclick: 'x' },
          content: [text('상황')],
        },
        paragraph(
          text('굵게', { type: 'bold', attrs: { style: 'x' } }),
          { type: 'hardBreak' },
          text('링크', {
            type: 'link',
            attrs: { href: 'https://example.com/a', target: '_top' },
          }),
        ),
        list(paragraph(text('하나')), list(paragraph(text('둘')))),
      ),
    );
    expect(content).toEqual([
      { type: 'heading', content: [{ type: 'text', text: '상황' }] },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: '굵게', marks: [{ type: 'bold' }] },
          { type: 'hardBreak' },
          {
            type: 'text',
            text: '링크',
            marks: [{ type: 'link', attrs: { href: 'https://example.com/a' } }],
          },
        ],
      },
      {
        type: 'bulletList',
        content: [
          {
            type: 'listItem',
            content: [
              { type: 'paragraph', content: [{ type: 'text', text: '하나' }] },
              {
                type: 'bulletList',
                content: [
                  {
                    type: 'listItem',
                    content: [
                      {
                        type: 'paragraph',
                        content: [{ type: 'text', text: '둘' }],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ]);
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,x',
    '//example.com',
    'mailto:me@example.com',
    7,
  ])('웹 주소가 아닌 링크는 글자만 남긴다: %s', (href) => {
    const { content } = parseCaseBody(
      doc(paragraph(text('눌러요', { type: 'link', attrs: { href } }))),
    );
    expect(content[0].content).toEqual([{ type: 'text', text: '눌러요' }]);
  });

  it.each([
    ['다른 모양', { type: 'html' }],
    ['모르는 조각', doc({ type: 'iframe', attrs: { src: 'x' } })],
    ['글자가 아닌 글', doc(paragraph({ type: 'text', text: {} }))],
    ['배열이 아닌 내용', doc({ type: 'paragraph', content: 'x' })],
    [
      '목록 안의 사진',
      doc(list({ type: 'photo', attrs: { id: randomUUID() } })),
    ],
    ['번호가 틀린 사진', doc({ type: 'photo', attrs: { id: '../secret' } })],
    ['빈 글', bodyOf('  ')],
    ['너무 긴 글', bodyOf('가'.repeat(10_001))],
    ['너무 깊은 목록', doc(list(list(list(list(paragraph(text('끝')))))))],
    [
      '너무 긴 사진 설명',
      doc({
        type: 'photo',
        attrs: { id: randomUUID(), caption: 'a'.repeat(201) },
      }),
    ],
    [
      '너무 많은 사진',
      doc(
        ...Array.from({ length: 21 }, () => ({
          type: 'photo',
          attrs: { id: randomUUID() },
        })),
      ),
    ],
  ])('%s은(는) 거절한다', (_, body) => {
    expect(() => parseCaseBody(body)).toThrow(BadRequestException);
  });

  it('글이 없어도 사진이 있으면 받는다', () => {
    const id = randomUUID();
    expect(parseCaseBody(doc({ type: 'photo', attrs: { id } }))).toMatchObject({
      photoIds: [id],
      excerpt: '',
    });
  });

  it('결과 아래의 글을, 없으면 첫 글을 목록에 보여준다', () => {
    const excerpt = (...lines: string[]) =>
      parseCaseBody(bodyOf(...lines)).excerpt;
    expect(excerpt('# 상황', '처음', '# 결과', '끝')).toBe('끝');
    expect(excerpt('# 상황', '처음', '# 결과', '# 맡은 부분', '나')).toBe(
      '처음',
    );
    expect(excerpt('자유롭게', '썼어요')).toBe('자유롭게');
    expect(
      parseCaseBody(
        doc(paragraph(text('이어'), text('지는', { type: 'bold' }))),
      ).excerpt,
    ).toBe('이어지는');
  });
});
