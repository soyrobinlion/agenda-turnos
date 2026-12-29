-- AlterTable
ALTER TABLE "Business" ADD COLUMN     "purgedAt" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "paymentProcessingSince" TIMESTAMPTZ(6);
