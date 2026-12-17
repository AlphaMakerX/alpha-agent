import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import {
  calculateAttractionDistanceTool,
  ChatGPTModel,
  runReActLoop,
  searchAttractionsTool,
} from "../index.js";

config({ path: fileURLToPath(new URL("../../../../.env", import.meta.url)), quiet: true });

const input = process.argv.slice(2).join(" ") ||
  "推荐杭州适合茶文化爱好者的景点，并估算中国茶叶博物馆到西湖的直线距离。";

try {
  const result = await runReActLoop(
    new ChatGPTModel(),
    input,
    [searchAttractionsTool, calculateAttractionDistanceTool],
    {
      maxSteps: 8,
      onTrace(event) {
        switch (event.type) {
          case "model_call":
            console.log(`\n[步骤 ${event.step}] 调用模型`);
            break;
          case "tool_requests":
            for (const call of event.calls) {
              console.log(`[步骤 ${event.step}] 模型请求工具 ${call.name}，调用编号 ${call.id}`);
              console.log(`参数：${call.arguments}`);
            }
            break;
          case "tool_result":
            console.log(`[步骤 ${event.step}] 工具结果 ${event.name}，调用编号 ${event.toolCallId}`);
            console.log(event.content);
            break;
          case "tool_error":
            console.log(`[步骤 ${event.step}] 工具错误 ${event.name}，调用编号 ${event.toolCallId}`);
            console.log(event.content);
            break;
          case "final_answer":
            console.log(`[步骤 ${event.step}] 最终回答\n${event.text}`);
            break;
          case "max_steps":
            console.log(`[步骤 ${event.step}] 达到最大步数，待处理工具调用未执行`);
            break;
        }
      },
    },
  );

  if (result.stopReason === "max_steps") {
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
