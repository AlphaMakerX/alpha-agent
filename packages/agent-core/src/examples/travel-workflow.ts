import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { ChatGPTModel, runTravelWorkflow } from "../index.js";

config({ path: fileURLToPath(new URL("../../../../.env", import.meta.url)), quiet: true });

const input = process.argv.slice(2).join(" ") || "帮我安排杭州两日游，总预算1500元，喜欢茶文化。";
try {
  const result = await runTravelWorkflow(new ChatGPTModel(), input);
  console.log(typeof result === "string" ? result : JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
