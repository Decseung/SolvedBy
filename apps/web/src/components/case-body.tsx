import { Fragment, type ReactNode } from "react";
import type { BodyNode, CaseBody as Body } from "@/lib/case-body";
import type { PhotoViewer } from "@/lib/photo";
import s from "./case-body.module.css";
import { Photo } from "./photo";

/** 에디터로 쓴 글을 조각마다 그린다. HTML로 바꿔 넣지 않아서 글에 든 코드가 실행되지 않는다. */
export function CaseBody({
  title,
  body,
  viewer = "public",
  compact = false,
}: {
  /** 설명 없는 사진을 읽어 줄 때 쓴다. */
  title: string;
  body: Body;
  viewer?: PhotoViewer;
  compact?: boolean;
}) {
  const draw = (nodes: BodyNode[] = []): ReactNode =>
    nodes.map((node, index) => (
      <Fragment key={index}>{drawOne(node)}</Fragment>
    ));
  const drawOne = (node: BodyNode): ReactNode => {
    switch (node.type) {
      case "heading":
        return <h3>{draw(node.content)}</h3>;
      case "paragraph":
        return <p>{draw(node.content)}</p>;
      case "bulletList":
        return <ul>{draw(node.content)}</ul>;
      case "orderedList":
        return <ol>{draw(node.content)}</ol>;
      case "listItem":
        return <li>{draw(node.content)}</li>;
      case "hardBreak":
        return <br />;
      case "text":
        return drawText(node);
      case "photo": {
        const { id, caption, width, height } = node.attrs as {
          id: string;
          caption: string;
          width: number;
          height: number;
        };
        return (
          <Photo
            photo={{ id, width, height }}
            caption={caption}
            alt={`${title} 사진`}
            viewer={viewer}
          />
        );
      }
    }
    return null;
  };
  return (
    <div className={`${s.body} ${compact ? s.compact : ""}`}>
      {draw(body.content)}
    </div>
  );
}

const drawText = ({ text, marks = [] }: BodyNode) =>
  marks.reduce<ReactNode>(
    (children, { type, attrs }) =>
      type === "bold" ? (
        <strong>{children}</strong>
      ) : type === "link" ? (
        <a
          href={String(attrs?.href)}
          target="_blank"
          rel="noopener noreferrer nofollow ugc"
        >
          {children}
        </a>
      ) : (
        children
      ),
    text,
  );
