-- CreateEnum
CREATE TYPE "PaymentLogSource" AS ENUM ('WEBHOOK', 'CHECKOUT_RETURN', 'CHECKOUT_CREATED', 'MANUAL_POLL');

-- CreateEnum
CREATE TYPE "PaymentLogOutcome" AS ENUM ('INITIATED', 'RECEIVED', 'APPLIED', 'DUPLICATE', 'REJECTED_INVALID_SIGNATURE', 'USER_NOT_FOUND', 'VERIFICATION_FAILED', 'DUNNING_TRIGGERED');

-- CreateEnum
CREATE TYPE "PaymentVerificationStatus" AS ENUM ('VERIFIED', 'VERIFY_FAILED', 'NOT_VERIFIED');

-- CreateTable
CREATE TABLE "PaymentLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "source" "PaymentLogSource" NOT NULL,
    "outcome" "PaymentLogOutcome" NOT NULL,
    "flutterwaveEventId" TEXT,
    "txRef" TEXT,
    "flutterwaveTransactionId" TEXT,
    "reportedStatus" TEXT,
    "verificationStatus" "PaymentVerificationStatus",
    "amountMinor" INTEGER,
    "currency" TEXT,
    "customerEmail" TEXT,
    "flutterwaveCustomerId" TEXT,
    "decidedPlan" "PlanTier",
    "previousPlan" "PlanTier",
    "rejectionReason" TEXT,
    "rawPayload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PaymentLog_txRef_idx" ON "PaymentLog"("txRef");

-- CreateIndex
CREATE INDEX "PaymentLog_userId_idx" ON "PaymentLog"("userId");

-- CreateIndex
CREATE INDEX "PaymentLog_createdAt_idx" ON "PaymentLog"("createdAt");

-- AddForeignKey
ALTER TABLE "PaymentLog" ADD CONSTRAINT "PaymentLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
