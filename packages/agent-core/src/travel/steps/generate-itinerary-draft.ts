import { Agent, type Model } from "../../agent.js";
import { itineraryDraftPrompt } from "../prompts/travel-assistant.js";
import type { TravelRequirements } from "../schemas/travel-requirements.js";

/** 根据旅行需求生成一份文本行程草稿。 */
export async function generateItineraryDraft(
  model: Model,
  requirements: TravelRequirements,
): Promise<string> {
  if (requirements.destination === null || requirements.days === null) {
    throw new Error("请补充旅行目的地和天数后再生成行程草稿");
  }

  const agent = new Agent({ model, systemPrompt: itineraryDraftPrompt });
  return agent.run(JSON.stringify(requirements));
}
