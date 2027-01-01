import type { Metadata } from "next";
import { Frame } from "../frame";
import { ForgotPassword } from "./forgot-password";

export const metadata: Metadata = { title: "비밀번호 찾기" };

export default function ForgotPasswordPage() {
  return (
    <Frame scene="letter" folded>
      <ForgotPassword />
    </Frame>
  );
}
