import { z } from "zod";

export const DIETARY_TYPES = ["veg", "non_veg", "vegan", "egg"] as const;

export const categoryInputSchema = z.object({
  name: z.string().min(1, "Category name is required").max(80),
  description: z.string().max(400).nullable().optional(),
  imageUrl: z.string().url().nullable().optional().or(z.literal("")),
  branchId: z.string().uuid().nullable().optional(),
  sortOrder: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

export const categoryUpdateSchema = categoryInputSchema.partial();

export const variantInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1, "Variant name is required").max(60),
  price: z.number().nonnegative("Variant price must be 0 or more"),
  isDefault: z.boolean().default(false),
  isAvailable: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(0),
});

export const addonInputSchema = z.object({
  id: z.string().uuid().optional(),
  groupName: z.string().min(1, "Group name is required").max(60).default("Extras"),
  name: z.string().min(1, "Add-on name is required").max(80),
  price: z.number().nonnegative("Add-on price must be 0 or more"),
  isRequired: z.boolean().default(false),
  minSelection: z.number().int().min(0).default(0),
  maxSelection: z.number().int().min(1).default(1),
  isAvailable: z.boolean().default(true),
});

export const menuItemInputSchema = z.object({
  name: z.string().min(1, "Food name is required").max(120),
  description: z.string().max(600).nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  branchId: z.string().uuid().nullable().optional(),
  basePrice: z
    .number()
    .nonnegative("Base price must be 0 or more")
    .nullable()
    .optional(),
  dietaryType: z.enum(["veg", "non_veg", "vegan", "egg", "unknown"]).default("veg"),
  dietaryLabels: z.array(z.string()).default([]),
  prepTimeMinutes: z.number().int().min(0).max(240).nullable().optional(),
  imageUrl: z.string().url().nullable().optional().or(z.literal("")),
  isAvailable: z.boolean().default(true),
  isPublished: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(0),
  variants: z.array(variantInputSchema).default([]),
  addons: z.array(addonInputSchema).default([]),
});

export const menuItemUpdateSchema = menuItemInputSchema.partial();

export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type MenuItemInput = z.infer<typeof menuItemInputSchema>;
export type VariantInput = z.infer<typeof variantInputSchema>;
export type AddonInput = z.infer<typeof addonInputSchema>;
