import { z } from "zod";

export const RESTAURANT_TYPES = [
  "Cafe",
  "Restaurant",
  "Hotel",
  "Bakery",
  "Food Court",
  "Cloud Kitchen",
  "Fast Food",
  "Other",
] as const;

export const DAYS_OF_WEEK = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

export const dayTimingSchema = z.object({
  open: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM format"),
  close: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM format"),
  closed: z.boolean(),
});

export const businessTimingsSchema = z.object({
  monday: dayTimingSchema,
  tuesday: dayTimingSchema,
  wednesday: dayTimingSchema,
  thursday: dayTimingSchema,
  friday: dayTimingSchema,
  saturday: dayTimingSchema,
  sunday: dayTimingSchema,
});

export const ownerInfoSchema = z.object({
  ownerName: z.string().min(2, "Owner name must be at least 2 characters"),
  email: z.string().email("Valid email is required"),
  phone: z.string().min(7, "Valid phone number is required"),
});

export const restaurantInfoSchema = z.object({
  restaurantName: z
    .string()
    .min(2, "Restaurant name must be at least 2 characters"),
  restaurantType: z.enum(RESTAURANT_TYPES),
  logoUrl: z.string().url().nullable().optional().or(z.literal("")),
  address: z.string().min(4, "Street address is required"),
  city: z.string().min(2, "City is required"),
  state: z.string().min(2, "State is required"),
  postalCode: z.string().min(3, "Postal code is required"),
  country: z.string().min(2, "Country is required"),
  contactNumber: z.string().min(7, "Contact number is required"),
});

export const branchInfoSchema = z.object({
  branchName: z.string().min(2, "Branch name is required"),
  branchCode: z
    .string()
    .min(2, "Branch code is required")
    .max(20, "Branch code must be 20 characters or less")
    .regex(/^[A-Za-z0-9_-]+$/, "Use letters, numbers, hyphens, or underscores"),
  branchAddress: z.string().min(4, "Branch address is required"),
  branchCity: z.string().min(2, "City is required"),
  branchState: z.string().min(2, "State is required"),
  branchPostalCode: z.string().min(3, "Postal code is required"),
  branchCountry: z.string().min(2, "Country is required"),
  branchPhone: z.string().min(7, "Branch phone is required"),
  branchEmail: z.string().email("Valid branch email is required"),
});

export const businessSettingsSchema = z.object({
  currency: z.string().min(3).max(5),
  timezone: z.string().min(2),
  businessTimings: businessTimingsSchema,
});

export const completeOnboardingSchema = ownerInfoSchema
  .merge(restaurantInfoSchema)
  .merge(branchInfoSchema)
  .merge(businessSettingsSchema);

export type CompleteOnboardingInput = z.infer<typeof completeOnboardingSchema>;

export const DEFAULT_BUSINESS_TIMINGS: z.infer<typeof businessTimingsSchema> = {
  monday: { open: "09:00", close: "22:00", closed: false },
  tuesday: { open: "09:00", close: "22:00", closed: false },
  wednesday: { open: "09:00", close: "22:00", closed: false },
  thursday: { open: "09:00", close: "22:00", closed: false },
  friday: { open: "09:00", close: "23:00", closed: false },
  saturday: { open: "09:00", close: "23:00", closed: false },
  sunday: { open: "10:00", close: "22:00", closed: false },
};
