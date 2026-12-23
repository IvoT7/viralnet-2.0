-- CreateTable
CREATE TABLE "leaderboard_entries" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "difficulty" TEXT NOT NULL,
    "pathogen" TEXT NOT NULL,
    "origin_city_id" TEXT NOT NULL,
    "seed" INTEGER NOT NULL,
    "moves" JSONB NOT NULL,
    "score" INTEGER NOT NULL,
    "grade" VARCHAR(1) NOT NULL,
    "deaths" INTEGER NOT NULL,
    "lives_saved" INTEGER NOT NULL,
    "days" INTEGER NOT NULL,
    "end_reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leaderboard_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "leaderboard_entries_difficulty_score_idx" ON "leaderboard_entries"("difficulty", "score" DESC);

-- AddForeignKey
ALTER TABLE "leaderboard_entries" ADD CONSTRAINT "leaderboard_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

