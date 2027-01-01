import { BadRequestException } from '@nestjs/common';
import { isURL, isUUID } from 'class-validator';

const MAX_TEXT = 10_000;
const MAX_NODES = 1_500;
const MAX_LIST_DEPTH = 3;
const MAX_CAPTION = 200;
export const MAX_PHOTOS = 20;
const EXCERPT_LENGTH = 200;

/** 에디터가 만든 글의 한 조각. 여기 적힌 것만 저장한다. */
export interface BodyNode {
  type: string;
  text?: string;
  marks?: { type: string; attrs?: { href: string } }[];
  attrs?: Record<string, string | number>;
  content?: BodyNode[];
}

const fail = (message = '글의 형식이 올바르지 않습니다.'): never => {
  throw new BadRequestException(message);
};

/**
 * 브라우저가 보낸 글에서 아는 것만 골라 새로 만든다.
 * 화면은 이 결과를 HTML로 바꾸지 않고 조각마다 그리므로, 코드가 섞여 들어올 수 없다.
 */
export function parseCaseBody(input: unknown) {
  const photoIds: string[] = [];
  let nodes = 0;
  let textLength = 0;

  const read = (value: unknown) => {
    if (typeof value !== 'object' || value === null) return fail();
    if (++nodes > MAX_NODES) return fail('글이 너무 깁니다.');
    return value as Record<string, unknown>;
  };
  const children = (node: Record<string, unknown>) => {
    const { content = [] } = node;
    return Array.isArray(content) ? (content as unknown[]) : fail();
  };

  const inline = (value: unknown): BodyNode => {
    const node = read(value);
    if (node.type === 'hardBreak') return { type: 'hardBreak' };
    // 0번 글자는 DB에 저장할 수 없다.
    const text =
      typeof node.text === 'string' ? node.text.replaceAll('\0', '') : '';
    if (node.type !== 'text' || !text) return fail();
    textLength += text.length;
    const marks = Array.isArray(node.marks)
      ? (node.marks as unknown[]).flatMap(mark)
      : [];
    return { type: 'text', text, ...(marks.length > 0 && { marks }) };
  };
  const withText = (type: string, node: Record<string, unknown>): BodyNode => {
    const content = children(node).map(inline);
    return { type, ...(content.length > 0 && { content }) };
  };
  const list = (
    type: string,
    node: Record<string, unknown>,
    depth: number,
  ): BodyNode => {
    if (depth > MAX_LIST_DEPTH) return fail('목록이 너무 깊습니다.');
    const content = children(node).map((value): BodyNode => {
      const item = read(value);
      if (item.type !== 'listItem') return fail();
      return {
        type: 'listItem',
        content: children(item).map((child) => block(child, depth + 1)),
      };
    });
    return content.length > 0 ? { type, content } : fail();
  };
  const block = (value: unknown, depth = 0): BodyNode => {
    const node = read(value);
    switch (node.type) {
      case 'paragraph':
        return withText('paragraph', node);
      case 'bulletList':
      case 'orderedList':
        return list(node.type, node, depth + 1);
      case 'heading':
        if (depth === 0) return withText('heading', node);
        break;
      case 'photo':
        if (depth === 0) return photo(node);
    }
    return fail();
  };
  const photo = (node: Record<string, unknown>): BodyNode => {
    const { id, caption = '' } = (node.attrs ?? {}) as Record<string, unknown>;
    if (!isUUID(id) || typeof caption !== 'string' || caption.includes('\0')) {
      return fail();
    }
    if (caption.length > MAX_CAPTION) {
      return fail(`사진 설명은 ${MAX_CAPTION}자까지 적을 수 있습니다.`);
    }
    photoIds.push(id as string);
    return { type: 'photo', attrs: { id: id as string, caption } };
  };

  const doc = read(input);
  if (doc.type !== 'doc') return fail();
  const content = children(doc).map((value) => block(value));
  if (textLength > MAX_TEXT) {
    return fail(
      `글은 ${MAX_TEXT.toLocaleString('ko-KR')}자까지 쓸 수 있습니다.`,
    );
  }
  if (new Set(photoIds).size !== photoIds.length) {
    return fail('같은 사진은 한 번만 넣을 수 있습니다.');
  }
  if (photoIds.length > MAX_PHOTOS) {
    return fail(`사진은 경험마다 ${MAX_PHOTOS}장까지 넣을 수 있습니다.`);
  }
  if (!content.some((node) => textOf(node)) && photoIds.length === 0) {
    return fail('내용을 적거나 사진을 넣어 주세요.');
  }
  return { content, photoIds, excerpt: excerptOf(content) };
}

/** 웹 주소가 아닌 링크는 글자만 남긴다. javascript: 같은 주소가 화면의 링크로 들어가지 못한다. */
function mark(value: unknown) {
  const { type, attrs } = (value ?? {}) as {
    type?: unknown;
    attrs?: { href?: unknown };
  };
  if (type === 'bold') return [{ type }];
  const href = attrs?.href;
  const isWeb =
    typeof href === 'string' &&
    href.length <= 2000 &&
    isURL(href, { protocols: ['http', 'https'], require_protocol: true });
  return type === 'link' && isWeb ? [{ type, attrs: { href } }] : [];
}

function textOf({ type, text, content = [] }: BodyNode): string {
  if (type === 'hardBreak') return ' ';
  if (text !== undefined) return text;
  // 굵은 글씨처럼 한 문단이 여러 조각일 때는 붙이고, 목록의 항목 사이는 띄운다.
  const isList = type === 'listItem' || type.endsWith('List');
  return content
    .map(textOf)
    .join(isList ? ' ' : '')
    .trim();
}

/** 목록에 보여줄 한 토막. '결과'라는 소제목이 있으면 그 아래 글을, 없으면 첫 글을 쓴다. */
function excerptOf(content: BodyNode[]) {
  const firstText = (from: number) => {
    for (const node of content.slice(from)) {
      if (node.type === 'heading') {
        if (from > 0) return '';
        continue;
      }
      const text = textOf(node);
      if (text) return text;
    }
    return '';
  };
  const result = content.findIndex(
    (node) => node.type === 'heading' && textOf(node) === '결과',
  );
  const text = (result >= 0 && firstText(result + 1)) || firstText(0);
  return Array.from(text).slice(0, EXCERPT_LENGTH).join('');
}
