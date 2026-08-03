-- AlterTable: link each Customer to the Agent (User) who manages them.
-- agentId is nullable — existing customers start unassigned (visible to
-- ADMIN only) until you assign them to an agent.
ALTER TABLE "Customer" ADD COLUMN "agentId" TEXT;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_agentId_fkey"
  FOREIGN KEY ("agentId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
