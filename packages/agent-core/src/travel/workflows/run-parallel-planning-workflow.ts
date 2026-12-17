import type { Model } from "../../agent.js";
import { extractTravelRequirements } from "../steps/extract-travel-requirements.js";
import { generateItineraryDraft, itineraryStyles } from "../steps/generate-itinerary-draft.js";
import { summarizeItineraries } from "../steps/summarize-itineraries.js";

/** 只提取一次需求，并行生成不同风格的行程，全部完成后再汇总。 */
export async function runParallelPlanningWorkflow(model: Model, input: string) {
  const requirements = await extractTravelRequirements(model, input);
  const candidates = await Promise.all(
    itineraryStyles.map(async (style) => ({
      style,
      draft: await generateItineraryDraft(model, requirements, style),
    })),
  );
  const summary = await summarizeItineraries(model, requirements, candidates);
  return { requirements, candidates, summary };
}
