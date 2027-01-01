import { Suspense } from "react";
import { ChatRoom } from "./chat-room";

export default function ChatPage() {
  return (
    <Suspense>
      <ChatRoom />
    </Suspense>
  );
}
