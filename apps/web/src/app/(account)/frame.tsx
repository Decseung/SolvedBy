import s from "./scene.module.css";
import { CardScene, LetterScene } from "./scenes";

/** 한쪽은 장면, 한쪽은 할 일. 가입에서 기업을 고르면 장면이 편지로 바뀐다. */
export function Frame({
  scene,
  folded = false,
  children,
}: {
  scene: "letter" | "card";
  /** 좁은 화면에서 장면을 접는다. 들어오자마자 글을 적는 화면에 쓴다. */
  folded?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={s.frame}>
      <div
        className={s.stage}
        data-scene={scene}
        data-folded={folded || undefined}
        aria-hidden="true"
      >
        {scene === "card" && <CardScene />}
        <LetterScene />
      </div>
      <main className={s.main}>
        <div className="w-full max-w-[400px]">{children}</div>
      </main>
    </div>
  );
}
