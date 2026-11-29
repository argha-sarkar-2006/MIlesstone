import { z } from "zod";

// Step 1: Basics
export const clientBasicsSchema = z.object({
  companyOrName: z.string().min(2, "Name or company is required"),
  logoUrl: z.string().optional(),
  industry: z.string().min(1, "Industry is required"),
  companySize: z.enum(["SOLO", "2_10", "11_50", "51_200", "200_PLUS"], {
    error: "Select company size",
  }),
  website: z.string().url("Must be a valid URL").optional().or(z.literal("")),
});

// Step 2: Contact
export const clientContactSchema = z.object({
  contactEmail: z.string().email("Valid email required"),
  contactPhone: z.string().optional(),
  location: z.string().min(2, "Location is required"),
  timezone: z.string().min(1, "Timezone is required"),
});

// Step 3: Hiring Preferences
export const clientPreferencesSchema = z.object({
  typicalBudgetRange: z.enum(["UNDER_500", "500_2000", "2000_10000", "10000_PLUS"], {
    error: "Select budget range",
  }),
  hiringUrgency: z.enum(["IMMEDIATELY", "WITHIN_WEEK", "WITHIN_MONTH", "FLEXIBLE"], {
    error: "Select urgency",
  }),
  preferredFreelancerLevel: z.enum(["ENTRY", "INTERMEDIATE", "EXPERT", "ANY"], {
    error: "Select preferred level",
  }),
  communicationStyle: z.enum(["ASYNC", "SYNC", "MIXED"], {
    error: "Select communication style",
  }),
});

// Step 4: Payment Method (mock)
export const clientPaymentSchema = z.object({
  paymentMethod: z.enum(["CARD", "BANK", "WALLET"], { error: "Select payment method" }),
  paymentDetails: z.string().optional(),
});

// Step 5: Verification (skippable/optional)
export const clientVerificationSchema = z.object({
  businessRegOrTaxId: z.string().optional(),
  verificationDocUrl: z.string().optional(),
});

// Step 6: Agreements
export const clientAgreementsSchema = z.object({
  termsAccepted: z.literal(true, { error: "You must accept the terms" }),
  conductAccepted: z.literal(true, { error: "You must accept the code of conduct" }),
  escrowAccepted: z.literal(true, { error: "You must accept the escrow policy" }),
});

// Full merged schema
export const clientSetupSchema = clientBasicsSchema
  .merge(clientContactSchema)
  .merge(clientPreferencesSchema)
  .merge(clientPaymentSchema)
  .merge(clientVerificationSchema)
  .merge(clientAgreementsSchema);

export type ClientSetupData = z.infer<typeof clientSetupSchema>;

export type ClientSetupStep =
  | "basics"
  | "contact"
  | "preferences"
  | "payment"
  | "verification"
  | "agreements"
  | "review";

export const CLIENT_STEPS: { key: ClientSetupStep; label: string; skippable?: boolean }[] = [
  { key: "basics", label: "Basics" },
  { key: "contact", label: "Contact" },
  { key: "preferences", label: "Preferences" },
  { key: "payment", label: "Payment" },
  { key: "verification", label: "Verification", skippable: true },
  { key: "agreements", label: "Agreements" },
  { key: "review", label: "Review" },
];
