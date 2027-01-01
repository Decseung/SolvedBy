import type { Metadata } from "next";
import { Frame } from "../frame";
import { ResetPassword } from "./reset-password";

export const metadata: Metadata = { title: "비밀번호 재설정" };

export default function ResetPasswordPage() {
  return (
    <Frame scene="letter" folded>
      <ResetPassword />
    </Frame>
  );
}
