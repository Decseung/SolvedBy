-- 네 칸으로 나눠 쓰던 경험을 소제목이 있는 글 하나로 옮긴다.
ALTER TABLE "ProblemCase" ADD COLUMN "body" JSONB, ADD COLUMN "excerpt" TEXT;

CREATE FUNCTION pg_temp.section(title TEXT, body TEXT) RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_build_array(jsonb_build_object(
      'type', 'heading',
      'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', title))
    )) || COALESCE(jsonb_agg(jsonb_build_object(
      'type', 'paragraph',
      'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', line))
    ) ORDER BY n), '[]')
  FROM unnest(string_to_array(replace(body, E'\r', ''), E'\n')) WITH ORDINALITY AS t(line, n)
  WHERE btrim(line) <> ''
$$;

UPDATE "ProblemCase" SET
  "excerpt" = btrim(left(regexp_replace("result", '\s+', ' ', 'g'), 200)),
  "body" = jsonb_build_object('type', 'doc', 'content',
    pg_temp.section('상황', "problem")
    || pg_temp.section('한 일', "decision")
    || pg_temp.section('결과', "result")
    || pg_temp.section('맡은 부분', "myRole")
    || CASE WHEN "evidenceUrl" IS NULL THEN '[]'::jsonb ELSE jsonb_build_array(
      jsonb_build_object(
        'type', 'heading',
        'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', '참고 링크'))
      ),
      jsonb_build_object(
        'type', 'paragraph',
        'content', jsonb_build_array(jsonb_build_object(
          'type', 'text',
          'text', "evidenceUrl",
          'marks', jsonb_build_array(jsonb_build_object(
            'type', 'link', 'attrs', jsonb_build_object('href', "evidenceUrl")
          ))
        ))
      )
    ) END
  );

ALTER TABLE "ProblemCase"
  ALTER COLUMN "body" SET NOT NULL,
  ALTER COLUMN "excerpt" SET NOT NULL,
  DROP COLUMN "problem",
  DROP COLUMN "decision",
  DROP COLUMN "result",
  DROP COLUMN "myRole",
  DROP COLUMN "evidenceUrl";

-- CreateTable
CREATE TABLE "CardPhoto" (
    "id" UUID NOT NULL,
    "candidateId" UUID NOT NULL,
    "caseId" UUID,
    "position" INTEGER NOT NULL DEFAULT 0,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CardPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeletedPhoto" (
    "id" UUID NOT NULL,

    CONSTRAINT "DeletedPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CardPhoto_candidateId_idx" ON "CardPhoto"("candidateId");

-- CreateIndex
CREATE INDEX "CardPhoto_caseId_position_idx" ON "CardPhoto"("caseId", "position");

-- AddForeignKey
ALTER TABLE "CardPhoto" ADD CONSTRAINT "CardPhoto_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardPhoto" ADD CONSTRAINT "CardPhoto_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "ProblemCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- 회원이 탈퇴하거나 운영자가 DB에서 바로 지워도 파일이 남지 않게, 지워진 사진의 번호를 적어 둔다.
CREATE FUNCTION "remember_deleted_photo"() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "DeletedPhoto" ("id") VALUES (OLD."id") ON CONFLICT DO NOTHING;
  RETURN NULL;
END
$$;
CREATE TRIGGER "CardPhoto_deleted" AFTER DELETE ON "CardPhoto"
  FOR EACH ROW EXECUTE FUNCTION "remember_deleted_photo"();
