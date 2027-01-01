"use client";

import { useRef } from "react";
import { type PhotoInfo, photoUrl, type PhotoViewer } from "@/lib/photo";

const SMALL_SIDE = 800;
const MAX_HEIGHT = 720;

/** 세로로 긴 사진이 화면을 다 차지하지 않는 너비. 불러오기 전에도 자리를 비워 둔다. */
export const photoStyle = ({ width, height }: Omit<PhotoInfo, "id">) => ({
  aspectRatio: `${width} / ${height}`,
  width: `min(100%, ${width}px, ${Math.round((MAX_HEIGHT * width) / height)}px)`,
});

/** 누르면 크게 본다. */
export function Photo({
  photo,
  caption,
  alt,
  viewer,
}: {
  photo: PhotoInfo;
  caption: string;
  /** 설명이 없을 때 대신 읽어 줄 말 */
  alt: string;
  viewer: PhotoViewer;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { id, width, height } = photo;
  const large = photoUrl(id, "large", viewer);
  const smallWidth = Math.round(
    width * Math.min(1, SMALL_SIDE / Math.max(width, height)),
  );
  return (
    <figure>
      <button
        type="button"
        aria-label={`${caption || alt} 크게 보기`}
        onClick={() => dialog.current?.showModal()}
        className="block w-full cursor-zoom-in rounded-2xl"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- API가 이미 줄여서 준다 */}
        <img
          src={large}
          srcSet={`${photoUrl(id, "small", viewer)} ${smallWidth}w, ${large} ${width}w`}
          sizes="(min-width: 768px) 720px, 100vw"
          alt={caption || alt}
          loading="lazy"
          style={photoStyle(photo)}
          className="rounded-2xl bg-face"
        />
      </button>
      {caption && (
        <figcaption className="mt-2 text-base text-muted">{caption}</figcaption>
      )}
      <dialog
        ref={dialog}
        aria-label={caption || alt}
        onClick={() => dialog.current?.close()}
        className="m-auto max-h-none max-w-none cursor-zoom-out bg-transparent backdrop:bg-ink/90"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={large}
          alt={caption || alt}
          loading="lazy"
          className="max-h-[calc(100dvh-112px)] max-w-[calc(100vw-32px)] rounded-lg"
        />
        <button
          type="button"
          className="button mx-auto mt-3 flex min-h-11 text-white hover:bg-white/15"
        >
          닫기
        </button>
      </dialog>
    </figure>
  );
}
