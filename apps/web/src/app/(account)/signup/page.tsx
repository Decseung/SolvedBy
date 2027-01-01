import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountForm, Fields } from "../account-form";
import { Frame } from "../frame";

export const metadata: Metadata = { title: "가입하기" };

export default function SignupPage() {
  return (
    <Frame scene="card">
      <Suspense fallback={<Fields mode="signup" next={null} />}>
        <AccountForm mode="signup" />
      </Suspense>
    </Frame>
  );
}
