import { z } from "zod";

// Step 1: Basics
export const basicsSchema = z.object({
  fullName: z.string().min(2, "Full name must be at least 2 characters"),
  photoUrl: z.string().optional(),
  headline: z.string().min(5, "Headline must be at least 5 characters").max(100, "Headline max 100 chars"),
  bio: z.string().max(500, "Bio must be 500 characters or fewer").optional(),
  location: z.string().min(2, "Location is required"),
  languages: z.array(z.string()).min(1, "Select at least one language"),
});

// Step 2: Skills
export const skillsSchema = z.object({
  category: z.string().min(1, "Please select a category"),
  skills: z.array(z.string()).min(1, "Select at least one skill"),
  experienceLevel: z.enum(["ENTRY", "INTERMEDIATE", "EXPERT"], {
    error: "Select experience level",
  }),
});

// Step 3: Portfolio (skippable)
export const portfolioItemSchema = z.object({
  id: z.string(),
  title: z.string().min(2, "Title required"),
  link: z.string().url("Must be a valid URL").optional().or(z.literal("")),
  description: z.string().max(300, "Max 300 chars").optional(),
});

export const portfolioSchema = z.object({
  projects: z.array(portfolioItemSchema).optional().default([]),
  githubUrl: z.string().url("Must be a valid URL").optional().or(z.literal("")),
  behanceUrl: z.string().url("Must be a valid URL").optional().or(z.literal("")),
});

// Step 4: Pricing & Availability
export const pricingSchema = z.object({
  rateType: z.enum(["HOURLY", "FIXED"], { error: "Select rate type" }),
  rateAmount: z.coerce.number().positive("Rate must be a positive number"),
  weeklyHours: z.coerce.number().min(1).max(80).optional(),
  startDate: z.string().optional(),
  timezone: z.string().min(1, "Timezone is required"),
});

// Step 5: Verification (skippable/mock)
export const verificationSchema = z.object({
  verificationIdUrl: z.string().optional(),
  verificationSelfieUrl: z.string().optional(),
});

// Step 6: Payout (mock)
export const payoutSchema = z.object({
  payoutMethod: z.enum(["UPI", "BANK", "PAYPAL"], { error: "Select a payout method" }),
  payoutDetails: z.string().optional(),
});

// Step 7: Agreements
export const agreementsSchema = z.object({
  termsAccepted: z.literal(true, { error: "You must accept the terms" }),
  conductAccepted: z.literal(true, { error: "You must accept the code of conduct" }),
  escrowAccepted: z.literal(true, { error: "You must accept the escrow policy" }),
});

// Full merged schema
export const freelancerSetupSchema = basicsSchema
  .merge(skillsSchema)
  .merge(portfolioSchema)
  .merge(pricingSchema)
  .merge(verificationSchema)
  .merge(payoutSchema)
  .merge(agreementsSchema);

export type FreelancerSetupData = z.infer<typeof freelancerSetupSchema>;

export type FreelancerSetupStep =
  | "basics"
  | "skills"
  | "portfolio"
  | "pricing"
  | "verification"
  | "payout"
  | "agreements"
  | "review";

export const FREELANCER_STEPS: { key: FreelancerSetupStep; label: string; skippable?: boolean }[] = [
  { key: "basics", label: "Basics" },
  { key: "skills", label: "Skills" },
  { key: "portfolio", label: "Portfolio", skippable: true },
  { key: "pricing", label: "Pricing" },
  { key: "verification", label: "Verification", skippable: true },
  { key: "payout", label: "Payout" },
  { key: "agreements", label: "Agreements" },
  { key: "review", label: "Review" },
];
