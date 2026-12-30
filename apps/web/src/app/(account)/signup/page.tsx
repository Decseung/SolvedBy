import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountForm, Fields } from "../account-form";

export const metadata: Metadata = { title: "가입하기" };

export default function SignupPage() {
  return (
    <Suspense fallback={<Fields mode="signup" next={null} />}>
      <AccountForm mode="signup" />
    </Suspense>
  );
}
