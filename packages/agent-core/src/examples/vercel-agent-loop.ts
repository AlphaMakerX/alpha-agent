import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import {
  createVercelAIProvider,
  runVercelTravelToolLoop,
  type VercelTravelToolName,
} from "../vercel-ai/index.js";

config({ path: fileURLToPath(new URL("../../../../.env", import.meta.url)), quiet: true });

const args = process.argv.slice(2);
const promptParts: string[] = [];
let maxSteps = 8;
let stopAfterTool: VercelTravelToolName | undefined;

for (let index = 0; index < args.length; index++) {
  if (args[index] === "--max-steps") {
    const value = args[++index];
    if (value === undefined) throw new Error("--max-steps 后需要一个正整数");
    maxSteps = Number(value);
  } else if (args[index] === "--stop-after-tool") {
    const value = args[++index];
    if (value !== "search_attractions" && value !== "calculate_attraction_distance") {
      throw new Error("--stop-after-tool 只能是 search_attractions 或 calculate_attraction_distance");
    }
    stopAfterTool = value;
  } else {
    promptParts.push(args[index]);
  }
}

const input = promptParts.join(" ") ||
  "推荐杭州适合茶文化爱好者的景点，并估算中国茶叶博物馆到西湖的直线距离。";

try {
  const result = await runVercelTravelToolLoop(createVercelAIProvider(), input, {
    maxSteps,
    stopAfterTool,
    onTrace(event) {
      switch (event.type) {
        case "prepare_step":
          console.log(`\n[步骤 ${event.stepNumber + 1}] prepareStep`);
          console.log(`模型：${event.model}，可用工具：${event.activeTools.join(", ") || "无"}，toolChoice：${event.toolChoice}`);
          break;
        case "step_end":
          for (const call of event.toolCalls) {
            console.log(`[步骤 ${event.stepNumber + 1}] 工具请求 ${call.name}，调用编号 ${call.id}`);
            console.log("参数：", call.input);
          }
          for (const result of event.toolResults) {
            console.log(`[步骤 ${event.stepNumber + 1}] 工具结果 ${result.name}，调用编号 ${result.id}`);
            console.log(result.output);
          }
          if (event.text) console.log(`[步骤 ${event.stepNumber + 1}] 模型文本\n${event.text}`);
          break;
        case "finished":
          console.log(`\n循环结束，stoppedBy=${event.stoppedBy}，stopReason=${event.stopReason}，steps=${event.steps}`);
          break;
      }
    },
  });

  if (result.text) console.log(`\n最终回答\n${result.text}`);
  else console.log("循环在工具调用或步数上限后停止，本次结果没有最终文本回答。");
  if (result.stopReason === "max_steps") process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
