import { Agent, type Model } from "../../agent.js";
import { parseModelOutput } from "../../structured-output/parse-model-output.js";
import { requestClassificationPrompt } from "../prompts/travel-assistant.js";
import { routeResultSchema, type RouteResult } from "../schemas/travel-workflow.js";

/** 对单条用户消息分类，返回经过校验的路由结果。 */
export async function classifyRequest(model: Model, input: string): Promise<RouteResult> {
  const agent = new Agent({ model, systemPrompt: requestClassificationPrompt });
  const text = await agent.run(input);
  return parseModelOutput(text, routeResultSchema, "请求分类结果");
}
