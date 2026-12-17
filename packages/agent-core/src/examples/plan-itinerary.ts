import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { ChatGPTModel, runOptimizationWorkflow, runParallelPlanningWorkflow } from "../index.js";

config({ path: fileURLToPath(new URL("../../../../.env", import.meta.url)), quiet: true });

const [mode, ...args] = process.argv.slice(2);
const input = args.join(" ") || "杭州一日游，总预算300元，喜欢茶文化。";
try {
  const model = new ChatGPTModel();
  if (mode !== "parallel" && mode !== "optimize") throw new Error("请选择 parallel 或 optimize");
  const run = mode === "parallel" ? runParallelPlanningWorkflow : runOptimizationWorkflow;
  console.log(JSON.stringify(await run(model, input), null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
