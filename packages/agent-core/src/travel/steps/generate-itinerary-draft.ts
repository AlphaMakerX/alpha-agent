import { Agent, type Model } from "../../agent.js";
import { itineraryDraftPrompt } from "../prompts/travel-assistant.js";
import type { TravelRequirements } from "../schemas/travel-requirements.js";

export const itineraryStyles = ["经济型", "舒适型", "深度体验型"] as const;
export type ItineraryStyle = (typeof itineraryStyles)[number];

/** 根据旅行需求生成一份文本行程草稿。 */
export async function generateItineraryDraft(
  model: Model,
  requirements: TravelRequirements,
  style?: ItineraryStyle,
): Promise<string> {
  if (requirements.destination === null || requirements.days === null) {
    throw new Error("请补充旅行目的地和天数后再生成行程草稿");
  }

  const systemPrompt = style
    ? `${itineraryDraftPrompt}\n在满足用户需求的前提下，生成${style}方案，体现该风格下的活动和交通选择。`
    : itineraryDraftPrompt;
  const agent = new Agent({ model, systemPrompt });
  return agent.run(JSON.stringify(requirements));
}
