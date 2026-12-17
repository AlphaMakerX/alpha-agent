import { Agent, type Model } from "../../agent.js";
import { itinerarySummaryPrompt } from "../prompts/travel-assistant.js";
import type { TravelRequirements } from "../schemas/travel-requirements.js";
import type { ItineraryStyle } from "./generate-itinerary-draft.js";

/** 将同一份需求和各风格的草稿一起交给模型比较。 */
export async function summarizeItineraries(
  model: Model,
  requirements: TravelRequirements,
  candidates: readonly { style: ItineraryStyle; draft: string }[],
): Promise<string> {
  const agent = new Agent({ model, systemPrompt: itinerarySummaryPrompt });
  return agent.run(JSON.stringify({ requirements, candidates }));
}
