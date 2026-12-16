/** 网页聊天入口，监听所有网络接口以支持局域网访问。 */
import { Agent } from "./agent.js";
import { ChatGPTModel } from "./chatgpt-model.js";
import { createWebServer } from "./web-server.js";

const port = Number(process.env.PORT ?? 8088);
const password = process.env.WEB_PASSWORD;
if (!password) {
  throw new Error("请在 .env 中设置 WEB_PASSWORD");
}

const server = createWebServer(new Agent({ model: new ChatGPTModel() }), password);

server.listen(port, "0.0.0.0", () => {
  console.log(`网页聊天已启动：http://0.0.0.0:${port}`);
  console.log("按 Ctrl+C 停止服务。");
});
