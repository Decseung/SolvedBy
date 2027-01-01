"use client";

import { Placeholder } from "@tiptap/extensions";
import {
  type Editor,
  EditorContent,
  useEditor,
  useEditorState,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { ListItem } from "@tiptap/extension-list";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import s from "@/components/case-body.module.css";
import {
  type CaseBody,
  editableBody,
  EMPTY_BODY,
  GUIDE,
  guideBody,
  isUnwritten,
} from "@/lib/case-body";
import { PHOTO_TYPES, uploadPhoto } from "@/lib/photo";
import { errorMessage, ErrorText, inputClass } from "./form";
import { PhotoNode } from "./photo-node";

const extensions = [
  // API가 받아 주는 것만 켠다. 다른 곳에서 붙여 넣은 글의 모양도 여기에 맞춰 정리된다.
  StarterKit.configure({
    heading: { levels: [3] },
    link: {
      openOnClick: false,
      defaultProtocol: "https",
      protocols: ["http", "https"],
      isAllowedUri: (url) => /^(https?:\/\/|[^:/?#]+(\/|$))/i.test(url),
    },
    listItem: false,
    blockquote: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    italic: false,
    strike: false,
    underline: false,
  }),
  ListItem.extend({
    content: "paragraph (paragraph | bulletList | orderedList)*",
  }),
  PhotoNode,
  Placeholder.configure({
    showOnlyCurrent: false,
    placeholder: ({ editor, node, pos }) => {
      if (node.type.name === "heading") return "소제목";
      const { doc } = editor.state;
      if (doc.childCount === 1) return "자유롭게 써 보세요.";
      // 길잡이 소제목 바로 아래 빈 줄에만 도움말을 보여준다.
      const before = doc.resolve(pos).nodeBefore;
      return before?.type.name === "heading"
        ? (GUIDE[before.textContent.trim() as keyof typeof GUIDE] ?? "")
        : "";
    },
  }),
];

/** 글과 사진을 자유롭게 쓰는 에디터 */
export function BodyEditor({
  label,
  value,
  onChange,
  disabled,
  canAddPhoto,
  onUploading,
}: {
  label: string;
  value: CaseBody;
  onChange: (body: CaseBody) => void;
  disabled: boolean;
  /** 카드를 저장해야 사진의 주인이 정해진다. */
  canAddPhoto: boolean;
  /** 올리는 중에는 저장하지 못하게 알린다. */
  onUploading: (uploading: boolean) => void;
}) {
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const latest = useRef(value);
  const [left, setLeft] = useState(0);
  const [error, setError] = useState("");

  const editor = useEditor({
    extensions,
    content: editableBody(value),
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: `${s.body} ${s.editor}`,
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": id,
      },
      handlePaste: (_, event) => addFiles(event.clipboardData?.files),
      handleDrop: (_, event, __, moved) =>
        !moved && addFiles(event.dataTransfer?.files),
    },
    onUpdate: ({ editor }) => {
      latest.current = editor.getJSON() as CaseBody;
      onChange(latest.current);
    },
  });

  // 랜딩에서 쓴 초안처럼 바깥에서 글이 바뀌면 다시 채운다.
  useEffect(() => {
    if (!editor || value === latest.current) return;
    latest.current = value;
    editor.commands.setContent(editableBody(value), { emitUpdate: false });
  }, [editor, value]);

  useEffect(() => {
    editor?.setEditable(!disabled, false);
  }, [editor, disabled]);

  /** 사진이 있으면 올리고 true를 돌려준다. */
  function addFiles(files?: FileList | null) {
    const photos = Array.from(files ?? []).filter((file) =>
      file.type.startsWith("image/"),
    );
    if (photos.length === 0) return false;
    if (!canAddPhoto) {
      setError("사진은 기본 정보를 저장한 뒤에 넣을 수 있어요.");
      return true;
    }
    void upload(photos);
    return true;
  }

  async function upload(files: File[]) {
    setError("");
    setLeft(files.length);
    onUploading(true);
    try {
      // 고른 순서대로 들어가게 한 장씩 올린다.
      for (const file of files) {
        const photo = await uploadPhoto(file);
        editor
          ?.chain()
          .focus()
          .insertContent([
            { type: "photo", attrs: { ...photo, caption: "" } },
            { type: "paragraph" },
          ])
          .run();
        setLeft((count) => count - 1);
      }
    } catch (cause) {
      setError(errorMessage(cause));
    }
    setLeft(0);
    onUploading(false);
  }

  const unwritten = isUnwritten(value);
  const hasGuide = value.content.some((node) => node.type === "heading");

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p id={id} className="font-semibold">
          {label}
        </p>
        {unwritten && (
          <button
            type="button"
            onClick={() => onChange(hasGuide ? EMPTY_BODY : guideBody())}
            className="min-h-11 text-base font-semibold text-brand underline-offset-4 hover:underline"
          >
            {hasGuide ? "빈 화면에서 쓰기" : "길잡이 넣기"}
          </button>
        )}
      </div>
      <div className="mt-1 rounded-3xl border border-line bg-white focus-within:border-brand">
        {editor && (
          <Toolbar
            editor={editor}
            disabled={disabled}
            uploading={left > 0}
            onPhoto={() =>
              canAddPhoto
                ? fileRef.current?.click()
                : setError("사진은 기본 정보를 저장한 뒤에 넣을 수 있어요.")
            }
          />
        )}
        <input
          ref={fileRef}
          type="file"
          accept={PHOTO_TYPES}
          multiple
          hidden
          onChange={(event) => {
            addFiles(event.target.files);
            // 같은 사진을 다시 골라도 알아차리게 비운다.
            event.target.value = "";
          }}
        />
        <EditorContent editor={editor} className="p-5 sm:p-6" />
      </div>
      <p role="status" className="mt-2 text-base text-muted empty:hidden">
        {left > 0 && `사진 올리는 중… ${left}장 남았어요`}
      </p>
      <div className="mt-2 empty:hidden">
        <ErrorText>{error}</ErrorText>
      </div>
    </div>
  );
}

const tool =
  "flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl px-2.5 text-base font-semibold hover:bg-face-deep disabled:cursor-default disabled:text-hint aria-pressed:bg-brand-soft aria-pressed:text-brand-deep";

function Toolbar({
  editor,
  disabled,
  uploading,
  onPhoto,
}: {
  editor: Editor;
  disabled: boolean;
  uploading: boolean;
  onPhoto: () => void;
}) {
  const [linking, setLinking] = useState(false);
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      heading: editor.isActive("heading"),
      bold: editor.isActive("bold"),
      bulletList: editor.isActive("bulletList"),
      orderedList: editor.isActive("orderedList"),
      link: editor.isActive("link"),
      canLink: editor.isActive("link") || !editor.state.selection.empty,
    }),
  });
  const run = (action: "heading" | "bold" | "bulletList" | "orderedList") => {
    const chain = editor.chain().focus();
    ({
      heading: () => chain.toggleHeading({ level: 3 }),
      bold: () => chain.toggleBold(),
      bulletList: () => chain.toggleBulletList(),
      orderedList: () => chain.toggleOrderedList(),
    })
      [action]()
      .run();
  };
  const toggles: [Parameters<typeof run>[0], string, ReactNode][] = [
    ["heading", "소제목", "소제목"],
    ["bold", "굵게", <b key="b">가</b>],
    [
      "bulletList",
      "목록",
      <Icon key="u" d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />,
    ],
    [
      "orderedList",
      "번호 목록",
      <Icon
        key="o"
        d="M10 6h10M10 12h10M10 18h10M4 4.5 5.5 4v5M4 14h2.5L4 18.5h2.5"
      />,
    ],
  ];
  return (
    <div
      // 길게 써도 사진 버튼이 늘 보이게 위쪽 메뉴 바로 아래에 붙는다.
      className="sticky top-[68px] z-[5] rounded-t-3xl border-b border-line bg-white p-1.5"
    >
      <div role="toolbar" aria-label="글 꾸미기" className="flex flex-wrap">
        <button
          type="button"
          disabled={disabled || uploading}
          onClick={onPhoto}
          className={`${tool} text-brand-deep`}
        >
          <Icon d="M4 5h16v14H4zM4 16l4.5-4.5 4 4 3-3L20 17M15.5 9h.01" />
          사진
        </button>
        {toggles.map(([name, label, children]) => (
          <button
            key={name}
            type="button"
            disabled={disabled}
            aria-label={label}
            title={label}
            aria-pressed={active[name]}
            // 누를 때 에디터의 선택이 풀리지 않게 한다.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => run(name)}
            className={tool}
          >
            {children}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled || !active.canLink}
          aria-label="링크"
          title="링크"
          aria-pressed={active.link}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() =>
            active.link
              ? editor.chain().focus().extendMarkRange("link").unsetLink().run()
              : setLinking(true)
          }
          className={tool}
        >
          <Icon d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
        </button>
      </div>
      {linking && (
        <LinkInput editor={editor} onClose={() => setLinking(false)} />
      )}
    </div>
  );
}

/** 고른 글자에 붙일 주소를 적는다. 바깥 폼 안에 있어서 form을 쓰지 않는다. */
function LinkInput({
  editor,
  onClose,
}: {
  editor: Editor;
  onClose: () => void;
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");

  function apply() {
    const text = url.trim();
    const href = /^https?:\/\//i.test(text) ? text : `https://${text}`;
    if (!URL.canParse(href) || !new URL(href).hostname.includes(".")) {
      return setError("웹 주소를 적어 주세요.");
    }
    editor.chain().focus().setLink({ href }).run();
    onClose();
  }

  return (
    <div className="px-1.5 pb-1.5">
      <div className="flex gap-2">
        <input
          autoFocus
          type="url"
          aria-label="링크 주소"
          placeholder="https://"
          maxLength={2000}
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              apply();
            }
            if (event.key === "Escape") {
              onClose();
              editor.commands.focus();
            }
          }}
          className={`${inputClass} mt-0! min-h-11 min-w-0`}
        />
        <button type="button" onClick={apply} className={`${tool} shrink-0`}>
          넣기
        </button>
        <button type="button" onClick={onClose} className={`${tool} shrink-0`}>
          취소
        </button>
      </div>
      <div className="mt-1 empty:hidden">
        <ErrorText>{error}</ErrorText>
      </div>
    </div>
  );
}

const Icon = ({ d }: { d: string }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className="size-5.5 fill-none stroke-current stroke-2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);
