import { z } from "zod";
import { Agent, type Model } from "./agent.js";
import { travelRequirementsPrompt } from "./prompts/travel-assistant.js";
import { travelRequirementsSchema, type TravelRequirements } from "./schemas/travel-requirements.js";

/** 从单条用户消息中提取旅行需求，校验通过后返回。 */
export async function extractTravelRequirements(
  model: Model,
  input: string,
): Promise<TravelRequirements> {
  const agent = new Agent({ model, systemPrompt: travelRequirementsPrompt });
  const text = await agent.run(input);

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (cause) {
    throw new Error("模型输出不是合法的 JSON", { cause });
  }

  const result = travelRequirementsSchema.safeParse(data, { error: z.locales.zhCN().localeError });
  if (!result.success) {
    throw new Error(`旅行需求校验失败：\n${z.prettifyError(result.error)}`, { cause: result.error });
  }
  return result.data;
}
