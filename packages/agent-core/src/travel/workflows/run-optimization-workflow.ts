import type { Model } from "../../agent.js";
import { itineraryPassingScore } from "../schemas/travel-workflow.js";
import { evaluateItinerary } from "../steps/evaluate-itinerary.js";
import { extractTravelRequirements } from "../steps/extract-travel-requirements.js";
import { generateItineraryDraft } from "../steps/generate-itinerary-draft.js";
import { rewriteItinerary } from "../steps/rewrite-itinerary.js";

const maxRewrites = 2;

/** 首稿不计入重写次数，每次修改后都重新评分。 */
export async function runOptimizationWorkflow(model: Model, input: string) {
  const requirements = await extractTravelRequirements(model, input);
  let draft = await generateItineraryDraft(model, requirements);
  let evaluation = await evaluateItinerary(model, requirements, draft);
  let rewrites = 0;

  while (evaluation.score < itineraryPassingScore && rewrites < maxRewrites) {
    draft = await rewriteItinerary(model, requirements, draft, evaluation.issues);
    rewrites++;
    evaluation = await evaluateItinerary(model, requirements, draft);
  }

  return { requirements, draft, evaluation, rewrites };
}
