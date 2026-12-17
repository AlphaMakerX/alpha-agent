import { Agent, type Model } from "../../agent.js";
import { classifyRequest } from "../steps/classify-request.js";
import { conciseTravelAssistantPrompt } from "../prompts/travel-assistant.js";
import { runPlanningWorkflow } from "./run-planning-workflow.js";

/** 按请求类型分发，规划返回完整工作流结果，查信息和闲聊返回文本。 */
export async function runTravelWorkflow(model: Model, input: string) {
  const route = await classifyRequest(model, input);

  switch (route.type) {
    case "information":
      return new Agent({ model, systemPrompt: conciseTravelAssistantPrompt }).run(input);
    case "planning":
      return runPlanningWorkflow(model, input);
    case "chat":
      return new Agent({ model }).run(input);
  }
}
