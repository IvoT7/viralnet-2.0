-- AlterTable
ALTER TABLE "regions" ADD COLUMN     "slug" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "regions_slug_key" ON "regions"("slug");

