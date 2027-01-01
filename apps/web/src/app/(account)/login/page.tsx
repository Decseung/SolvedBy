import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountForm, Fields } from "../account-form";
import { Frame } from "../frame";

export const metadata: Metadata = { title: "로그인" };

export default function LoginPage() {
  return (
    <Frame scene="letter">
      <Suspense fallback={<Fields mode="login" next={null} />}>
        <AccountForm mode="login" />
      </Suspense>
    </Frame>
  );
}
