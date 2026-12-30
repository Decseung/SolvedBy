"use client";

import { createContext, use, useState, type ReactNode } from "react";

const WriterName = createContext<[string, (name: string) => void]>([
  "",
  () => {},
]);

/** 카드에 쓴 이름을 페이지 끝의 서명까지 이어 준다. */
export function WriterNameProvider({ children }: { children: ReactNode }) {
  return <WriterName value={useState("")}>{children}</WriterName>;
}

export const useWriterName = () => use(WriterName);
