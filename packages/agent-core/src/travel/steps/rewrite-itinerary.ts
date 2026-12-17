import { Agent, type Model } from "../../agent.js";
import { itineraryRewritePrompt } from "../prompts/travel-assistant.js";
import type { TravelRequirements } from "../schemas/travel-requirements.js";

/** 根据评估反馈重写一次行程，返回修订后的完整草稿。 */
export async function rewriteItinerary(
  model: Model,
  requirements: TravelRequirements,
  draft: string,
  issues: readonly string[],
): Promise<string> {
  const agent = new Agent({ model, systemPrompt: itineraryRewritePrompt });
  return agent.run(JSON.stringify({ requirements, draft, issues }));
}
