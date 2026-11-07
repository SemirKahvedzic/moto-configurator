import { z } from "zod";

/**
 * Zod schemas for everything that crosses a trust boundary: local storage,
 * share URLs, form input and the inquiry API.
 */

export const selectionValueSchema = z.union([z.string().min(1), z.array(z.string().min(1))]);

export const vehicleConfigurationSchema = z.object({
  version: z.literal(1),
  vehicleId: z.string().min(1),
  selectedOptions: z.record(z.string(), selectionValueSchema),
  selectedCameraId: z.string().min(1),
});

export const savedConfigurationSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  createdAt: z.string().min(1),
  configuration: vehicleConfigurationSchema,
  totalPrice: z.number().nonnegative(),
  currency: z.string().length(3),
});

export const savedConfigurationListSchema = z.array(savedConfigurationSchema);

/** Compact representation used inside share URLs. */
export const shareParamSchema = z.object({
  v: z.literal(1),
  id: z.string().min(1),
  c: z.string().min(1),
  s: z.record(z.string(), selectionValueSchema),
});

export const configurationNameSchema = z
  .string()
  .trim()
  .max(80, "Name must be 80 characters or fewer.");

export const inquiryCustomerSchema = z.object({
  fullName: z.string().trim().min(2, "Please enter your full name.").max(100),
  email: z.email("Please enter a valid email address."),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9\s().-]{5,24}$/, "Please enter a valid phone number."),
  country: z.string().trim().min(2, "Please select your country."),
  message: z.string().trim().max(2000, "Message must be 2000 characters or fewer.").default(""),
});

export type InquiryCustomerInput = z.input<typeof inquiryCustomerSchema>;

export const inquiryRequestSchema = z.object({
  customer: inquiryCustomerSchema,
  configuration: vehicleConfigurationSchema,
  shareUrl: z.url().optional(),
});

export type InquiryRequest = z.infer<typeof inquiryRequestSchema>;
