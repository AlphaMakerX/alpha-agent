/** 使用同一个问题比较两套旅行助手系统指令的回答差异。 */
import { config } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Agent, ChatGPTModel } from "../index.js";
import {
  conciseTravelAssistantPrompt,
  detailedTravelAssistantPrompt,
} from "../travel/prompts/travel-assistant.js";

const packageDirectory = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(packageDirectory, "../../../../.env") });

const question = process.argv.slice(2).join(" ") || "我想去东京玩五天，预算有限，应该怎么安排？";
const prompts = [
  ["简洁版", conciseTravelAssistantPrompt],
  ["详细版", detailedTravelAssistantPrompt],
] as const;

for (const [label, systemPrompt] of prompts) {
  const agent = new Agent({ model: new ChatGPTModel(), systemPrompt });
  const result = await agent.runWithUsage(question);
  console.log(`\n--- ${label} ---\n${result.text}`);
  console.log(
    `Token 用量：输入 ${result.usage?.promptTokens ?? "未知"}，输出 ${result.usage?.completionTokens ?? "未知"}，总计 ${result.usage?.totalTokens ?? "未知"}`,
  );
}
