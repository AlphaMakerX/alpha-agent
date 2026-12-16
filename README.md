# alpha-agent

打造一个[通用 Agent](docs/product/overview.md)，让你用自然语言交代目标，由它[规划并执行任务](docs/develop/architecture/overview.md)，帮你处理写代码以外的各类工作和生活事务。

## 使用最基础的 Agent Core

目前的 `Agent` 负责保存单个实例的对话历史，并在每次 `run()` 时调用一次模型。模型由 `Model` 接口提供。`ChatGPTModel` 使用 OpenAI 兼容的 Chat Completions API，Agent Core 目前还没有工具调用能力。

### 配置 ChatGPT 模型

在项目根目录的 `.env` 中填写 API 配置：

```env
LLM_API_KEY=你的_API_Key
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL_ID=gpt-4o-mini
```

`LLM_BASE_URL` 是 API 的基础地址，适配器会在后面补上 `/chat/completions`。使用兼容 OpenAI Chat Completions 协议的服务时，也可以填写它提供的基础地址和模型名称。

```ts
import { Agent } from "./agent.js";
import { ChatGPTModel } from "./chatgpt-model.js";

const agent = new Agent({
  model: new ChatGPTModel(),
  systemPrompt: "请用简洁的中文回答。",
});

console.log(await agent.run("你好"));
console.log(await agent.run("再简短一点")); // 会带上此前的对话历史
console.log(agent.history);
```

把上面的代码保存为 `src/example.ts`，安装依赖后运行：

```sh
npm install
npx tsx src/example.ts
```

`ChatGPTModel` 会自动加载项目根目录的 `.env`。也可以在构造时传入 `apiKey`、`baseUrl` 和 `model` 覆盖环境变量。每次调用 `run()` 会把系统提示词、此前对话和本轮用户消息一起传给模型。历史只保存在当前 `Agent` 实例中，创建新实例会开始新对话。模型请求失败时会抛出错误，该轮消息不会加入历史。

### 启动命令行对话

项目提供了一个 CLI 入口 `src/main.ts`，它创建一个 `Agent` 并持续读取终端输入，共享同一份多轮对话历史。配置好 `.env` 后，在项目根目录运行：

```sh
npm install
npm start
```

输入内容并按回车发送。输入 `/exit` 或 `/quit` 退出。也可以直接在自己的代码中导入 `Agent`，使用 `await agent.run("你的消息")`，不需要通过 CLI。

### 启动网页版对话

在 `.env` 中配置好 `WEB_PASSWORD` 和模型环境变量后，在项目根目录运行：

```sh
npm run web
```

服务监听 `0.0.0.0:8088`，可在本机打开 `http://localhost:8088`，或在同一网络内通过这台电脑的局域网 IP 访问。输入 `.env` 中的 `WEB_PASSWORD` 登录。登录状态使用 HttpOnly Cookie，8 小时后过期。页面支持多轮对话、快捷问题和换行输入。对话历史保存在当前服务进程的内存里，停止服务后会清空。

## 项目规划

- **[产品规划](docs/product/)**　[产品概览](docs/product/overview.md)记录产品定位和关键体验。[产品经理待办清单](docs/product/plan.md)列出已完成的决策、每天和 AI 讨论的方案，以及要定下来的事项。
- **[开发规划](docs/develop/)**：我会持续更新[开发计划](docs/develop/plan.md)，列出每天要实现的功能和验收标准，并在[架构文档](docs/develop/architecture/overview.md)中说明模块分工和任务执行流程。
