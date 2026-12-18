# Day 11 使用 Vercel AI SDK 的 ToolLoopAgent

## 学习目标

Day 10 的 `runReActLoop()` 手动完成模型调用、工具执行和消息回传。Day 11 使用 Vercel AI SDK 的 `ToolLoopAgent` 重写相同的旅行任务，观察 SDK 接管的循环控制，并通过 `prepareStep` 改变每一步的可用工具和模型设置。

- [x] 使用 Vercel AI SDK `ToolLoopAgent` 执行 Day 10 的多工具任务
- [x] 用 `isStepCount()` 限制最大步骤
- [x] 用 `hasToolCall()` 在指定工具调用后停止
- [x] 用 `prepareStep` 记录或调整每一步的工具、工具选择和模型
- [x] 记录 SDK 的 `stoppedBy` 以及更具体的停止原因
- [x] 使用 SDK mock 模型测试循环，不依赖真实模型服务

## 运行示例

根目录 `.env` 配置 `LLM_API_KEY`、`LLM_BASE_URL` 和 `LLM_MODEL_ID` 后运行：

```sh
npm run vercel-agent-loop -w @alpha/agent-core -- "推荐杭州适合茶文化爱好者的景点，并估算中国茶叶博物馆到西湖的直线距离。"
```

默认最多执行 8 个模型步骤。也可以控制上限：

```sh
npm run vercel-agent-loop -w @alpha/agent-core -- --max-steps 4 "查杭州景点并估算距离"
```

为了单独观察 `hasToolCall()`，可要求在景点查询工具完成后停止：

```sh
npm run vercel-agent-loop -w @alpha/agent-core -- --stop-after-tool search_attractions "查询杭州景点"
```

当工具停止条件命中时，SDK 已经执行了该步骤里的工具调用并拿到结果，但不会继续调用模型生成总结。同一步由模型请求的其他工具也会按该步骤的执行策略处理。程序会报告停止原因和已有工具结果，不把工具结果误称为最终回答。

## ToolLoopAgent 的循环

实现位于 [tool-loop-agent.ts](../../../../packages/agent-core/src/vercel-ai/tool-loop-agent.ts)。Provider 和工具适配器在 Day 11 Step 1–3 中完成，现有业务工具来自 [search-attractions.ts](../../../../packages/agent-core/src/travel/tools/search-attractions.ts) 和 [calculate-attraction-distance.ts](../../../../packages/agent-core/src/travel/tools/calculate-attraction-distance.ts)。SDK 适配器复用这些工具的 Schema、描述和执行函数。

创建 `ToolLoopAgent` 时传入模型、系统指令、本地工具以及 `stopWhen` 条件。调用 `agent.generate({ prompt })` 后，SDK 处理这些步骤：

1. 调用模型并解析模型响应。
2. 校验工具输入并执行工具函数。
3. 将工具结果关联原 `toolCallId` 并加入下一次模型调用。
4. 根据自然结束条件或 `stopWhen` 停止循环。

Day 10 手写实现显式维护消息数组并逐个分发工具调用。Day 11 由 SDK 管理消息和执行过程，调用方可以从 `result.steps`、`result.toolCalls`、`result.toolResults` 和 `result.usage` 检查运行结果。

## 停止条件与停止原因

`stopWhen` 接受一个或多个停止条件，任意条件命中就结束循环。本例显式设置 `isStepCount(maxSteps)`，默认上限是 8 步。SDK 的 `isStepCount(20)` 默认上限是 20 步，显式指定上限能让运行约束清楚可见。

通过 `--stop-after-tool` 指定工具时，再组合 `hasToolCall(toolName)`。它会在最近一步出现指定工具调用后停止。工具本身会按正常 SDK 流程执行，相关结果保存在那一步。调用方要检查 `stoppedBy` 和最终回答文本，判断是否还需要继续处理。

SDK 结果的 `stoppedBy` 表示循环停止类别：

| `stoppedBy` | 含义 |
| --- | --- |
| `model` | 模型自然结束，没有需要继续执行的工具调用 |
| `stop-condition` | `isStepCount` 或 `hasToolCall` 等条件命中 |
| `tool-without-execute` | 调用的工具没有程序执行函数 |
| `approval` | 工具需要审批，循环等待外部决定 |

运行封装还返回 `stopReason`。当 `stoppedBy` 为 `stop-condition` 时，它会区分 `max_steps` 与 `tool_call`。`stoppedBy` 来自 SDK，`stopReason` 由当前封装根据 SDK 步骤数和配置的停止工具归类。

注意 SDK 的步骤编号从 0 开始。运行 CLI 展示时加 1，便于阅读。

## prepareStep

`prepareStep` 在每次模型调用之前运行。它收到 `stepNumber`、此前的 `steps`、当前 `model`、指令和消息等信息，可以返回当前步骤的配置。

例如，第一步只暴露景点查询工具，第二步切换到距离计算工具并强制选用它：

```ts
prepareStep({ stepNumber }) {
  if (stepNumber === 0) {
    return { activeTools: ["search_attractions"] };
  }
  if (stepNumber === 1) {
    return {
      activeTools: ["calculate_attraction_distance"],
      toolChoice: { type: "tool", toolName: "calculate_attraction_distance" },
    };
  }
  return { activeTools: [] };
}
```

`prepareStep` 也可以通过 `model` 字段为当前这一步选择另一个模型。示例测试会用模拟模型确认切换发生在指定步骤。返回的 `activeTools` 或 `toolChoice` 只控制模型收到的可用能力和选择约束，具体执行仍由 AI SDK 调用本地 `execute` 函数。

Day 11 的运行轨迹记录每次 `prepareStep` 的步骤编号、模型、可用工具和工具选择，也记录模型返回的公开文本、工具请求和工具结果。轨迹不读取或输出模型隐藏的思维过程。

## 与 Day 10 手写实现比较

| 方面 | Day 10 `runReActLoop()` | Day 11 `ToolLoopAgent` |
| --- | --- | --- |
| 消息历史 | 手动追加 assistant 工具请求和 tool 结果 | SDK 内部维护并传递 |
| 执行工具 | 自己按工具名称分发、校验和调用 | SDK 根据工具定义调用 `execute` |
| 循环上限 | 手写 `for` 循环，并在最终上限步留下待执行请求 | `isStepCount()` 停止，SDK 会先处理该步的工具，再按停止条件结束 |
| 步骤调整 | 需自行加回调或分支 | `prepareStep` 提供模型、工具和请求设置 |
| 停止状态 | 自定义 `stopReason` 和待执行工具列表 | SDK 返回 `stoppedBy`、`steps`、`finishReason` 等信息 |
| 同一步的多个工具 | `for...of` 顺序执行 | 默认可并发执行，可用 `toolCallConcurrency: 1` 串行化 |

步数上限的执行时机不同。Day 10 在最后一次模型响应仍要求工具时，不执行该请求。Vercel AI SDK 在模型步骤产生工具调用后，先执行本地工具，再判断 `stopWhen`。因此达到 `isStepCount(1)` 时，第一步的工具会执行，结果会进入返回结果，但不会再触发第二次模型调用。这个差异是比较两种实现时需要留意的 Harness 行为。

如果同一步同时触发最大步数和 `hasToolCall`，`stoppedBy` 都是 `stop-condition`，当前封装的 `stopReason` 优先归类为 `max_steps`。

SDK 的停止条件不能撤销已经执行的副作用。Day 11 使用的是只读本地查询工具，若将来改用写入或付费工具，需要在工具执行前设计相应确认流程。

## 一次真实模型调用

使用配置好的 OpenAI-compatible Provider 执行示例任务时，模型在第 1 步同时请求了景点查询和距离计算。SDK 执行两个工具并回传结果，第 2 步生成最终回答。结果报告 `stoppedBy=model`、`stopReason=model`，总计 2 个模型步骤。景点查询返回了杭州的三个本地景点，距离工具估算中国茶叶博物馆到西湖约 3.1 公里。

## 学习结论

Vercel AI SDK 的 Agent 类把常见的模型循环、工具执行和停止条件封装起来，并提供 `prepareStep` 作为每一步的控制点。框架减少了需要手动维护的消息与循环代码。手写循环让每次分支、工具执行时机和停止行为都可直接检查。

两种实现都要由应用明确设置安全上限，并根据返回的停止状态决定任务是否完成。SDK 的默认步数上限是防止循环失控和费用增长的保护措施。

## 测试

```sh
node --test --import tsx packages/agent-core/test/vercel-ai-tool-loop.test.ts
npm run typecheck
npm test
```

测试使用 Vercel AI SDK 的 `MockLanguageModelV4`，覆盖多工具循环、最大步骤、`hasToolCall`、`prepareStep` 的工具与模型调整，以及停止原因分类。测试无需调用外部模型服务。
