import { z } from "zod";

/** 四个字段必须齐全，用户未提供的信息用 null 表示。 */
export const travelRequirementsSchema = z.strictObject({
  destination: z.string().trim().min(1).nullable(),
  days: z.number().int().positive().nullable(),
  // 本次旅行的总预算，单位为人民币元。
  budget: z.number().nonnegative().nullable(),
  preferences: z.array(z.string().trim().min(1)).nullable(),
});

export type TravelRequirements = z.infer<typeof travelRequirementsSchema>;
