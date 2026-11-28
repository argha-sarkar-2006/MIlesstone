-- CreateEnum
CREATE TYPE "AccountRole" AS ENUM ('ADMIN', 'CLIENT', 'FREELANCER');

-- AlterTable
ALTER TABLE "user"
  ADD COLUMN "password_hash" TEXT,
  ADD COLUMN "account_role" "AccountRole" NOT NULL DEFAULT 'CLIENT';
