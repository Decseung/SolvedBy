/** 에디터로 쓴 글의 한 조각. API의 case-body.ts가 받아 주는 것과 같아야 한다. */
export interface BodyNode {
  type: string;
  text?: string;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  attrs?: Record<string, unknown>;
  content?: BodyNode[];
}

export interface CaseBody {
  type: "doc";
  content: BodyNode[];
}

/** 글을 시작할 때 넣어 주는 소제목과, 그 아래 빈 곳에 흐리게 보이는 도움말 */
export const GUIDE = {
  상황: "무엇이 문제였나요? 그때 모습을 사진으로 보여 줘도 좋아요.",
  "한 일": "무엇을, 왜 그렇게 했나요? 하던 모습이나 만든 것을 넣어 보세요.",
  결과: "무엇이 달라졌거나, 무엇을 배웠나요? 전과 후 사진이 있으면 한눈에 보여요.",
  "맡은 부분": "함께 했다면 내가 한 일을 적어 주세요.",
};
type Section = keyof typeof GUIDE;

const toText = (text: string): BodyNode[] =>
  text ? [{ type: "text", text }] : [];

/** 길잡이 소제목이 들어간 글. 이미 쓴 내용이 있으면 그 아래에 넣는다. */
export const guideBody = (
  written: Partial<Record<Section, string>> = {},
): CaseBody => ({
  type: "doc",
  content: Object.keys(GUIDE).flatMap((title) => [
    { type: "heading", content: toText(title) },
    ...(written[title as Section] ?? "").split("\n").map((line) => ({
      type: "paragraph",
      content: toText(line.trim()),
    })),
  ]),
});

export const EMPTY_BODY: CaseBody = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

export const textOf = ({ text, content = [] }: BodyNode): string =>
  text ?? content.map(textOf).join("");

const isEmpty = (node: BodyNode) =>
  node.type !== "photo" && !textOf(node).trim();
const isGuide = (node?: BodyNode) =>
  node?.type === "heading" && textOf(node).trim() in GUIDE;

/** 길잡이 말고는 아직 쓴 것이 없는지 */
export const isUnwritten = ({ content }: CaseBody) =>
  content.every((node) => isEmpty(node) || isGuide(node));

/** 저장하기 전에 빈 줄과, 아래에 아무것도 쓰지 않은 길잡이 소제목을 뺀다. */
export function cleanBody({ content }: CaseBody): CaseBody {
  const filled = content.filter((node) => !isEmpty(node));
  return {
    type: "doc",
    content: filled.filter((node, index) => {
      const next = filled[index + 1];
      return !isGuide(node) || (next && next.type !== "heading");
    }),
  };
}

/** 사진 바로 뒤에는 커서를 둘 수 없어서, 고칠 때는 글을 쓸 빈 줄을 넣어 준다. */
export const editableBody = ({ content }: CaseBody): CaseBody => ({
  type: "doc",
  content: content.flatMap((node, index) =>
    node.type === "photo" && content[index + 1]?.type !== "paragraph"
      ? [node, { type: "paragraph" }]
      : [node],
  ),
});
