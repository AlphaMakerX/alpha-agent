# alpha-agent

本仓库按职责拆分为三个 workspace。

```text
apps/
  web/                 Next.js 页面、React 组件、Tailwind、tRPC HTTP 适配
packages/
  server/              tRPC router、认证、Service、Repository 和 Drizzle
  agent-core/          Agent、Message、Model 接口与 ChatGPT 模型适配器
```

依赖方向为 `web → server → agent-core`。Server 中的业务逻辑不依赖 Next.js，当前由 Web 的 App Router 承载 tRPC HTTP handler。未来需要独立部署时，可以新增 Server 启动入口并复用现有 package。

## 配置

复制 `.env.example` 为 `.env`，填写模型 API Key、Base URL、模型名称、网页密码和 PostgreSQL 16 连接地址。

```env
LLM_API_KEY=你的_API_Key
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL_ID=gpt-4o-mini
WEB_PASSWORD=你的网页登录密码
DATABASE_URL=postgres://USER:PASSWORD@localhost:5432/alpha_agent
```

`.env` 不会提交到 Git。

## 数据库

确保 PostgreSQL 16 正在运行，并已创建 `alpha_agent` 数据库，然后运行：

```sh
npm install
npm run db:migrate
```

修改 `packages/server/src/database/schema.ts` 后，用 `npm run db:generate` 生成 migration。

## 启动

```sh
npm run dev
```

开发服务监听 `0.0.0.0:8088`。打开 `http://localhost:8088`，使用 `WEB_PASSWORD` 登录。生产模式使用 `npm run build && npm start`。

聊天记录持久化在 PostgreSQL。当前还是共享单线程聊天记录，尚无多用户或多会话隔离，适合个人或受信任网络使用。

独立启动 Agent Core 的命令行对话可运行 `npm run cli`。CLI 从根目录 `.env` 读取模型配置，输入 `/exit` 或 `/quit` 退出。每次调用会打印模型回答，以及输入、输出和总 token 用量。

## Workspace 命令

```sh
npm run typecheck
npm test
npm run db:generate
npm run db:migrate
npm run cli
```

各包也可以单独运行，例如 `npm run dev --workspace @alpha/web`、`npm run typecheck --workspace @alpha/server`。
