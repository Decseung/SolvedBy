/** 넓은 화면에서 대화를 고르기 전에 오른쪽에 보인다. 좁은 화면에서는 목록만 나온다. */
export default function ChatsPage() {
  return (
    <p className="m-auto hidden text-muted lg:block">대화를 골라 주세요.</p>
  );
}
