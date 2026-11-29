import { z } from "zod";

export const milestoneSchema = z.object({
  id: z.string(),
  name: z.string().min(2, "Milestone name required"),
  deliverable: z.string().min(5, "Describe the deliverable"),
  amount: z.coerce.number().positive("Amount must be positive"),
  dueDate: z.string().min(1, "Due date required"),
});

export const projectSetupSchema = z
  .object({
    // Overview (client)
    title: z.string().min(5, "Project title required"),
    overview: z.string().min(20, "Overview must be at least 20 characters"),

    // Scope & deliverables (client, freelancer confirms)
    deliverables: z.array(z.string().min(3)).min(1, "Add at least one deliverable"),

    // Timeline
    startDate: z.string().min(1, "Start date required"),
    targetEndDate: z.string().min(1, "End date required"),

    // Budget
    paymentType: z.enum(["FIXED", "HOURLY"]),
    totalBudget: z.coerce.number().positive("Budget must be positive"),
    hourlyRate: z.coerce.number().positive().optional(),

    // Milestones (both)
    milestones: z.array(milestoneSchema).min(1, "Add at least one milestone"),

    // Escrow (client)
    escrowEnabled: z.boolean().default(true),
    escrowTerms: z.string().optional(),

    // Communication
    communicationChannel: z.enum(["EMAIL", "SLACK", "WHATSAPP", "DISCORD", "OTHER"]),
    communicationChannelDetail: z.string().optional(),

    // Access & resources (client)
    accessResources: z
      .array(z.object({ id: z.string(), label: z.string(), urlOrNote: z.string() }))
      .optional()
      .default([]),

    // Revisions
    revisionsAllowed: z.coerce.number().min(0).max(20).default(2),

    // IP & confidentiality
    ipOwnership: z.enum(["CLIENT", "FREELANCER", "SHARED"]),
    confidentialityNotes: z.string().optional(),

    // Cancellation
    cancellationTerms: z.string().optional(),

    // Sign-off
    freelancerConfirmedScope: z.boolean().default(false),
    clientSigned: z.boolean().default(false),
    freelancerSigned: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    // Milestone amounts must sum to totalBudget
    if (data.milestones && data.milestones.length > 0 && data.totalBudget) {
      const sum = data.milestones.reduce((acc, m) => acc + (m.amount || 0), 0);
      const diff = Math.abs(sum - data.totalBudget);
      if (diff > 0.01) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["milestones"],
          message: `Milestone amounts (${sum.toFixed(2)}) must equal total budget (${data.totalBudget.toFixed(2)})`,
        });
      }
    }
    // End date must be after start date
    if (data.startDate && data.targetEndDate) {
      if (new Date(data.targetEndDate) <= new Date(data.startDate)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetEndDate"],
          message: "End date must be after start date",
        });
      }
    }
  });

export type ProjectSetupData = z.infer<typeof projectSetupSchema>;
export type MilestoneData = z.infer<typeof milestoneSchema>;

export type ProjectSetupStatus =
  | "DRAFT"
  | "PENDING_FREELANCER"
  | "PENDING_CLIENT"
  | "SIGNED"
  | "ACTIVE";
