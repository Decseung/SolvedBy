import type { Metadata } from "next";
import { Suspense } from "react";
import { Frame } from "../../frame";
import { SocialSignup, SocialSignupLoading } from "./social-signup";

export const metadata: Metadata = { title: "가입 마무리" };

export default function SocialSignupPage() {
  return (
    <Frame scene="card">
      <Suspense fallback={<SocialSignupLoading />}>
        <SocialSignup />
      </Suspense>
    </Frame>
  );
}
