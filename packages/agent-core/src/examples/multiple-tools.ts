import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import {
  ChatGPTModel,
  calculateAttractionDistanceTool,
  runToolWorkflow,
  searchAttractionsTool,
} from "../index.js";

config({ path: fileURLToPath(new URL("../../../../.env", import.meta.url)), quiet: true });

const input = process.argv.slice(2).join(" ") ||
  "推荐杭州适合茶文化爱好者的景点，并估算中国茶叶博物馆到西湖的直线距离。";
try {
  const result = await runToolWorkflow(new ChatGPTModel(), input, [
    searchAttractionsTool,
    calculateAttractionDistanceTool,
  ]);
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
