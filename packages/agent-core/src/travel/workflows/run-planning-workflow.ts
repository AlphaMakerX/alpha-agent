import type { Model } from "../../agent.js";
import { extractTravelRequirements } from "../steps/extract-travel-requirements.js";
import { generateItineraryDraft } from "../steps/generate-itinerary-draft.js";
import { reviewItineraryDraft } from "../steps/review-itinerary-draft.js";

/** 依次提取需求、生成草稿并检查，保留每一步的结果。 */
export async function runPlanningWorkflow(model: Model, input: string) {
  const requirements = await extractTravelRequirements(model, input);
  const draft = await generateItineraryDraft(model, requirements);
  const review = await reviewItineraryDraft(model, requirements, draft);
  return { requirements, draft, review };
}
