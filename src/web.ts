/** 网页聊天入口，默认只监听本机以便本地使用。 */
import { Agent } from "./agent.js";
import { ChatGPTModel } from "./chatgpt-model.js";
import { createWebServer } from "./web-server.js";

const port = Number(process.env.PORT ?? 3000);
const server = createWebServer(new Agent({ model: new ChatGPTModel() }));

server.listen(port, "127.0.0.1", () => {
  console.log(`网页聊天已启动：http://localhost:${port}`);
  console.log("按 Ctrl+C 停止服务。");
});
