import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { ChatGPTModel, runManualToolWorkflow, searchAttractionsTool } from "../index.js";

config({ path: fileURLToPath(new URL("../../../../.env", import.meta.url)), quiet: true });

const input = process.argv.slice(2).join(" ") || "我喜欢茶文化，杭州有哪些值得去的景点？";
try {
  const result = await runManualToolWorkflow(new ChatGPTModel(), input, searchAttractionsTool);
  console.log("模型首次响应：", JSON.stringify(result.request, null, 2));
  for (const toolResult of result.toolResults) {
    console.log("程序执行结果：", toolResult.content);
  }
  console.log("模型最终响应：", JSON.stringify(result.final, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
