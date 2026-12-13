import { z } from "zod";
import type { FoodType } from "@/types/menu";

export const foodTypeSchema = z.enum([
  "vegetarian",
  "non_vegetarian",
  "vegan",
  "egg",
  "unknown",
]);

export const extractedVariantSchema = z.object({
  name: z.string().min(1),
  size: z.string().nullable().default(null),
  portion: z.string().nullable().default(null),
  price: z.number().nonnegative().nullable(),
});

export const extractedAddonSchema = z.object({
  name: z.string().min(1),
  price: z.number().nonnegative().nullable(),
});

export const extractedMenuItemSchema = z.object({
  name: z.string().min(1),
  price: z.number().nonnegative().nullable(),
  description: z.string().nullable().default(null),
  food_type: foodTypeSchema.default("unknown"),
  dietary_labels: z.array(z.string()).default([]),
  original_language: z.string().nullable().default(null),
  variants: z.array(extractedVariantSchema).default([]),
  add_ons: z.array(extractedAddonSchema).default([]),
  source_page: z.number().int().positive().default(1),
  confidence: z.number().min(0).max(1),
});

export const extractedMenuCategorySchema = z.object({
  name: z.string().min(1),
  description: z.string().nullable().default(null),
  items: z.array(extractedMenuItemSchema).default([]),
});

export const extractedMenuResultSchema = z.object({
  categories: z.array(extractedMenuCategorySchema),
  detected_languages: z.array(z.string()).default([]),
  warnings: z.array(z.string()).default([]),
});

export const updateImportItemSchema = z.object({
  id: z.string().uuid(),
  category_name: z.string().min(1).nullable().optional(),
  category_description: z.string().nullable().optional(),
  item_name: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  price: z.number().nonnegative().nullable().optional(),
  dietary_type: foodTypeSchema.optional(),
  variants: z.array(extractedVariantSchema).optional(),
  addons: z.array(extractedAddonSchema).optional(),
  duplicate_resolution: z
    .enum(["pending", "merge", "keep_separate", "skip"])
    .optional(),
  review_status: z
    .enum(["pending", "approved", "rejected", "edited"])
    .optional(),
  is_selected: z.boolean().optional(),
});

export const publishMenuImportSchema = z.object({
  jobId: z.string().uuid(),
  approvedByOwner: z.literal(true),
  selectedItemIds: z.array(z.string().uuid()).min(1),
});

export function mapFoodTypeToDbDietaryType(
  foodType: string | null | undefined
): "veg" | "non_veg" | "vegan" | "egg" | "unknown" {
  switch (foodType) {
    case "vegetarian":
    case "veg":
      return "veg";
    case "non_vegetarian":
    case "non_veg":
      return "non_veg";
    case "vegan":
      return "vegan";
    case "egg":
      return "egg";
    default:
      return "unknown";
  }
}

export function mapDbDietaryTypeToFoodType(
  dietaryType: string | null | undefined
): FoodType {
  switch (dietaryType) {
    case "veg":
    case "vegetarian":
      return "vegetarian";
    case "non_veg":
    case "non_vegetarian":
      return "non_vegetarian";
    case "vegan":
      return "vegan";
    case "egg":
      return "egg";
    default:
      return "unknown";
  }
}
