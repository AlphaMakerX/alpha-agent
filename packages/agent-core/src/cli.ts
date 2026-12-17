/** 命令行入口，通过 Agent 和 ChatGPTModel 提供多轮对话。 */
import { config } from "dotenv";
import { stdin, stdout } from "node:process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";
import { Agent } from "./agent.js";
import { ChatGPTModel } from "./models/chatgpt-model.js";

const packageDirectory = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(packageDirectory, "../../../.env") });

const readline = createInterface({ input: stdin, output: stdout });
const agent = new Agent({ model: new ChatGPTModel() });

console.log("开始对话，输入 /clear 清空历史，输入 /exit 或 /quit 退出。");
readline.setPrompt("你> ");
readline.prompt();

try {
  for await (const line of readline) {
    const input = line.trim();

    if (input === "/exit" || input === "/quit") {
      break;
    }

    if (input === "/clear") {
      agent.clearHistory();
      console.log("对话历史已清空。\n");
      readline.prompt();
      continue;
    }

    if (input) {
      try {
        const result = await agent.runWithUsage(input);
        console.log(`\nAgent> ${result.text}`);
        console.log(
          `Token 用量：输入 ${result.usage?.promptTokens ?? "未知"}，输出 ${result.usage?.completionTokens ?? "未知"}，总计 ${result.usage?.totalTokens ?? "未知"}\n`,
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`\n调用模型失败：${message}\n`);
      }
    }

    readline.prompt();
  }
} finally {
  readline.close();
}
