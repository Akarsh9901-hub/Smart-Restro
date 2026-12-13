import { z } from "zod";

export const createTableSchema = z.object({
  branchId: z.string().uuid("Valid branch is required"),
  tableNumber: z.string().min(1, "Table number is required").max(30),
  tableName: z.string().max(60).nullable().optional(),
  capacity: z.number().int().min(1).max(50).default(4),
  section: z.string().max(60).nullable().optional(),
  generateQr: z.boolean().default(true),
});

export const bulkCreateTablesSchema = z.object({
  branchId: z.string().uuid("Valid branch is required"),
  prefix: z.string().min(1).max(20).default("Table "),
  startNumber: z.number().int().min(1).max(999).default(1),
  count: z.number().int().min(1).max(50),
  padDigits: z.number().int().min(1).max(4).default(2),
  capacity: z.number().int().min(1).max(50).default(4),
  section: z.string().max(60).nullable().optional(),
  generateQr: z.boolean().default(true),
});

export const updateTableSchema = z.object({
  branchId: z.string().uuid().optional(),
  tableNumber: z.string().min(1).max(30).optional(),
  tableName: z.string().max(60).nullable().optional(),
  capacity: z.number().int().min(1).max(50).optional(),
  section: z.string().max(60).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const qrActionSchema = z.object({
  action: z.enum(["activate", "disable", "revoke", "regenerate"]),
});

export type CreateTableInput = z.infer<typeof createTableSchema>;
export type BulkCreateTablesInput = z.infer<typeof bulkCreateTablesSchema>;
export type UpdateTableInput = z.infer<typeof updateTableSchema>;
export type QrActionInput = z.infer<typeof qrActionSchema>;
