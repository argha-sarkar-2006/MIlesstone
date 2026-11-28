import { Prisma } from "@prisma/client";

export const tenantExtension = Prisma.defineExtension({
  name: "milestonelock-context",
});
