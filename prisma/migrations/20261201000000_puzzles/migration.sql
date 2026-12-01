-- CreateTable
CREATE TABLE "puzzles" (
    "date" CHAR(10) NOT NULL,
    "number" INTEGER NOT NULL,
    "language" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "file" TEXT NOT NULL,
    "before" TEXT NOT NULL,
    "after" TEXT NOT NULL,
    "fixed" TEXT NOT NULL,
    "test" TEXT NOT NULL,
    "answer_line" SMALLINT NOT NULL,
    "answer_reason" TEXT NOT NULL,
    "comment" TEXT NOT NULL,
    "leads" TEXT[],
    "proof_failure" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "puzzles_pkey" PRIMARY KEY ("date")
);

-- CreateIndex
CREATE UNIQUE INDEX "puzzles_number_key" ON "puzzles"("number");


-- Supabase exposes public tables over its REST API. No policies means only the app (owner role) can read it.
ALTER TABLE "puzzles" ENABLE ROW LEVEL SECURITY;
