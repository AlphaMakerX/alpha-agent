import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { ChatGPTModel, extractTravelRequirements } from "../index.js";

config({ path: fileURLToPath(new URL("../../../../.env", import.meta.url)), quiet: true });

const input = process.argv.slice(2).join(" ") || "去杭州玩三天，总预算两千元，喜欢茶文化和徒步。";
try {
  const result = await extractTravelRequirements(new ChatGPTModel(), input);
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
