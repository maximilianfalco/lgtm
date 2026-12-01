-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "times" (
    "date" CHAR(10) NOT NULL,
    "token_id" UUID NOT NULL,
    "time_ms" INTEGER NOT NULL,
    "tries" SMALLINT NOT NULL,
    "solved" BOOLEAN NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "times_pkey" PRIMARY KEY ("date","token_id")
);


-- Supabase serves public tables over its REST API with the anon key. RLS with no policies shuts that door.
-- The app connects as the table owner, which RLS does not apply to.
ALTER TABLE "times" ENABLE ROW LEVEL SECURITY;
