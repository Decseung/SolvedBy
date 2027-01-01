/** 에디터가 만든 글. 줄마다 문단 하나이고, '# '로 시작하면 소제목이다. */
export const bodyOf = (...lines: string[]) => ({
  type: 'doc',
  content: lines.map((line) => ({
    type: line.startsWith('# ') ? 'heading' : 'paragraph',
    content: [{ type: 'text', text: line.replace(/^# /, '') }],
  })),
});
