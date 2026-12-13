import { z } from "zod";

export const dietaryTypeSchema = z.enum([
  "veg",
  "non_veg",
  "vegan",
  "egg",
  "unknown",
]);

export const extractedVariantSchema = z.object({
  name: z.string().min(1),
  price: z.number().nonnegative().nullable(),
});

export const extractedAddonSchema = z.object({
  name: z.string().min(1),
  price: z.number().nonnegative().nullable(),
});

export const extractedMenuItemSchema = z.object({
  categoryName: z.string().min(1).nullable(),
  name: z.string().min(1),
  description: z.string().nullable(),
  price: z.number().nonnegative().nullable(),
  currency: z.string().min(1).nullable(),
  dietaryType: dietaryTypeSchema.default("unknown"),
  variants: z.array(extractedVariantSchema).default([]),
  addons: z.array(extractedAddonSchema).default([]),
  confidenceScore: z.number().min(0).max(1),
  sourcePage: z.number().int().positive().optional(),
  notes: z.string().nullable().optional(),
});

export const extractedMenuResultSchema = z.object({
  detectedLanguages: z.array(z.string()).default([]),
  categories: z.array(z.string()).default([]),
  items: z.array(extractedMenuItemSchema),
  warnings: z.array(z.string()).default([]),
});

export const publishApprovalSchema = z.object({
  jobId: z.string().uuid(),
  approvedByOwner: z.literal(true),
  selectedItemIds: z.array(z.string().uuid()).min(1),
});

export type ExtractedMenuResultInput = z.infer<typeof extractedMenuResultSchema>;
export type PublishApprovalInput = z.infer<typeof publishApprovalSchema>;
