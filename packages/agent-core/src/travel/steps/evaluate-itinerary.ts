import { Agent, type Model } from "../../agent.js";
import { parseModelOutput } from "../../structured-output/parse-model-output.js";
import { itineraryEvaluationPrompt } from "../prompts/travel-assistant.js";
import type { TravelRequirements } from "../schemas/travel-requirements.js";
import { itineraryEvaluationSchema, type ItineraryEvaluation } from "../schemas/travel-workflow.js";

/** 评估当前行程，返回分数和修改反馈。 */
export async function evaluateItinerary(
  model: Model,
  requirements: TravelRequirements,
  draft: string,
): Promise<ItineraryEvaluation> {
  const agent = new Agent({ model, systemPrompt: itineraryEvaluationPrompt });
  const text = await agent.run(JSON.stringify({ requirements, draft }));
  return parseModelOutput(text, itineraryEvaluationSchema, "行程评分结果");
}
