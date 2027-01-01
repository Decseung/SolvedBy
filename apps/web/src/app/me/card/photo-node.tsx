"use client";

import { mergeAttributes, Node } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import {
  type NodeViewProps,
  NodeViewWrapper,
  ReactNodeViewRenderer,
} from "@tiptap/react";
import { photoStyle } from "@/components/photo";
import { photoUrl } from "@/lib/photo";

const attribute = (name: string, fallback: unknown = null) => ({
  default: fallback,
  parseHTML: (element: HTMLElement) => element.getAttribute(`data-${name}`),
  renderHTML: (attrs: Record<string, unknown>) => ({
    [`data-${name}`]: attrs[name],
  }),
});

/** 글 사이에 놓는 사진. 다른 사이트에서 복사한 그림은 받지 않고, 직접 올린 것만 쓴다. */
export const PhotoNode = Node.create({
  name: "photo",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: () => ({
    id: attribute("id"),
    width: attribute("width"),
    height: attribute("height"),
    caption: attribute("caption", ""),
  }),
  parseHTML: () => [{ tag: "figure[data-id]" }],
  renderHTML: ({ HTMLAttributes }) => [
    "figure",
    mergeAttributes(HTMLAttributes),
  ],
  addNodeView: () => ReactNodeViewRenderer(PhotoView),
});

const small =
  "min-h-11 rounded-xl px-3 text-base font-semibold text-muted hover:bg-face-deep hover:text-ink disabled:cursor-default disabled:text-line disabled:hover:bg-transparent";

function PhotoView({
  node,
  editor,
  getPos,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const { id, caption } = node.attrs as { id: string; caption: string };
  const size = {
    width: Number(node.attrs.width),
    height: Number(node.attrs.height),
  };

  /** 휴대폰에서는 끌어서 옮기기 어려워서 버튼으로 앞뒤 조각과 자리를 바꾼다. */
  function move(direction: -1 | 1) {
    const from = getPos();
    if (from === undefined) return;
    const { tr, doc } = editor.state;
    const start = doc.resolve(from).index();
    // 빈 줄은 건너뛴다. 눌렀는데 그대로인 것처럼 보이지 않게 한다.
    let index = start + direction;
    while (
      doc.maybeChild(index)?.type.name === "paragraph" &&
      doc.child(index).content.size === 0
    ) {
      index += direction;
    }
    if (!doc.maybeChild(index)) return;
    let to = 0;
    for (let i = 0; i < (direction < 0 ? index : index + 1); i++) {
      to += doc.child(i).nodeSize;
    }
    if (direction > 0) to -= node.nodeSize;
    tr.delete(from, from + node.nodeSize).insert(to, node);
    tr.setSelection(NodeSelection.create(tr.doc, to)).scrollIntoView();
    editor.view.dispatch(tr);
  }

  return (
    <NodeViewWrapper as="figure">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photoUrl(id, "large", "owner")}
        alt={caption || "올린 사진"}
        style={photoStyle(size)}
        data-drag-handle
        className="cursor-grab rounded-2xl bg-face"
      />
      <input
        // 한글을 쓰는 도중에 값을 다시 넣으면 글자가 깨져서 처음 값만 준다.
        defaultValue={caption}
        onChange={(event) => updateAttributes({ caption: event.target.value })}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          // 바깥 폼이 저장되지 않게 하고, 사진 다음 글로 간다.
          event.preventDefault();
          const from = getPos();
          if (from !== undefined)
            editor.commands.focus(from + node.nodeSize + 1);
        }}
        aria-label="사진 설명"
        placeholder="사진 설명 (선택)"
        maxLength={200}
        className="mt-2 block min-h-11 w-full rounded-xl px-3 text-base placeholder:text-hint hover:bg-face focus-visible:bg-white focus-visible:outline-offset-0"
      />
      <div className="flex flex-wrap">
        <button type="button" onClick={() => move(-1)} className={small}>
          위로
        </button>
        <button type="button" onClick={() => move(1)} className={small}>
          아래로
        </button>
        <button type="button" onClick={() => deleteNode()} className={small}>
          사진 빼기
        </button>
      </div>
    </NodeViewWrapper>
  );
}
