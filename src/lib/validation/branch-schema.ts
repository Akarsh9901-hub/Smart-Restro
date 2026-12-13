import { z } from "zod";

export const createBranchSchema = z.object({
  name: z.string().min(2, "Branch name must be at least 2 characters"),
  code: z
    .string()
    .min(2, "Branch code must be at least 2 characters")
    .max(20, "Branch code must be 20 characters or less")
    .regex(/^[A-Za-z0-9_-]+$/, "Use letters, numbers, hyphens, or underscores"),
  address: z.string().min(4, "Address is required"),
  city: z.string().min(2, "City is required"),
  state: z.string().min(2, "State is required"),
  postalCode: z.string().min(3, "Postal code is required"),
  country: z.string().min(2, "Country is required"),
  phone: z.string().min(7, "Phone number is required"),
  email: z.string().email("Valid email is required").optional().or(z.literal("")),
  managerUserId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().default(true),
});

export const updateBranchSchema = createBranchSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
