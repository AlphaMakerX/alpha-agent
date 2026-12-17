import { z } from "zod";

/** 请求分类只允许查信息、做规划和闲聊三种结果。 */
export const routeResultSchema = z.strictObject({
  type: z.enum(["information", "planning", "chat"]),
});

export type RouteResult = z.infer<typeof routeResultSchema>;
export type RequestType = RouteResult["type"];

/** 问题列表仅记录导致草稿未通过检查的原因。 */
export const itineraryReviewSchema = z.strictObject({
  passed: z.boolean(),
  issues: z.array(z.string().trim().min(1)),
}).refine(({ passed, issues }) => passed === (issues.length === 0), {
  path: ["issues"],
  message: "检查通过时问题列表必须为空，未通过时至少列出一个问题",
});

export type ItineraryReview = z.infer<typeof itineraryReviewSchema>;
