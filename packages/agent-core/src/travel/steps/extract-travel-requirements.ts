import { Agent, type Model } from "../../agent.js";
import { parseModelOutput } from "../../structured-output/parse-model-output.js";
import { travelRequirementsPrompt } from "../prompts/travel-assistant.js";
import { travelRequirementsSchema, type TravelRequirements } from "../schemas/travel-requirements.js";

/** 从单条用户消息中提取旅行需求，校验通过后返回。 */
export async function extractTravelRequirements(
  model: Model,
  input: string,
): Promise<TravelRequirements> {
  const agent = new Agent({ model, systemPrompt: travelRequirementsPrompt });
  const text = await agent.run(input);
  return parseModelOutput(text, travelRequirementsSchema, "旅行需求");
}
