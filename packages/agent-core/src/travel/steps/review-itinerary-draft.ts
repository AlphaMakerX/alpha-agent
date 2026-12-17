import { Agent, type Model } from "../../agent.js";
import { parseModelOutput } from "../../structured-output/parse-model-output.js";
import { itineraryReviewPrompt } from "../prompts/travel-assistant.js";
import type { TravelRequirements } from "../schemas/travel-requirements.js";
import { itineraryReviewSchema, type ItineraryReview } from "../schemas/travel-workflow.js";

/** 对照原始旅行需求检查草稿，返回检查结论和问题列表。 */
export async function reviewItineraryDraft(
  model: Model,
  requirements: TravelRequirements,
  draft: string,
): Promise<ItineraryReview> {
  const agent = new Agent({ model, systemPrompt: itineraryReviewPrompt });
  const text = await agent.run(JSON.stringify({ requirements, draft }));
  return parseModelOutput(text, itineraryReviewSchema, "行程草稿检查结果");
}
