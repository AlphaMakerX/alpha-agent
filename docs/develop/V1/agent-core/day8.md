# Day 8 第一个工具：本地景点查询

## 学习目标

工具是由程序执行的能力。模型可以根据工具说明提出调用请求，但不会直接运行程序函数。本日手动完成一次从模型请求到工具结果回传的闭环，暂不实现自动工具循环。

- [x] 定义通用工具契约
- [x] 实现本地景点查询工具
- [x] 定义工具调用消息结构
- [x] 扩展模型适配器并解析请求
- [x] 程序校验并执行工具，再把结果交回模型
- [x] 编写测试、CLI 示例和本文档

## 运行示例

在仓库根目录的 `.env` 中配置 `LLM_API_KEY`、`LLM_BASE_URL` 和 `LLM_MODEL_ID`，运行：

```sh
npm run attraction-tool -w @alpha/agent-core -- "我喜欢茶文化，杭州有哪些值得去的景点？"
```

CLI 会分段打印模型的首次响应、程序执行的本地查询结果和模型最终回复。

本地数据覆盖杭州、成都、西安和北京。未知城市会返回空列表及“暂无本地景点数据”，不会请求外部服务。

## 工具定义

通用契约位于 [tools/tool.ts](../../../../packages/agent-core/src/tools/tool.ts)。工具包含名称、描述、发送给模型的 JSON Schema 参数描述、程序执行前使用的 Zod 输入 Schema，以及执行函数。

具体的景点工具位于 [search-attractions.ts](../../../../packages/agent-core/src/travel/tools/search-attractions.ts)。

```ts
{
  name: "search_attractions",
  description: "按城市查询本地景点推荐……",
  parameters: {
    type: "object",
    properties: { city: { type: "string", description: "要查询的城市名称" } },
    required: ["city"],
    additionalProperties: false,
  },
  inputSchema: z.strictObject({
    city: z.string().trim().min(1),
  }),
  execute({ city }) { /* 查询本地数据 */ },
}
```

描述和 JSON Schema 是给模型看的提示，帮助它决定何时调用以及如何组织参数。它们不等于安全校验。模型给出的参数仍必须由程序用 Zod 再检查。

## 模型请求与程序执行

`ChatGPTModel.completeWithTools()` 会把消息和工具定义发送给 OpenAI 兼容的 Chat Completions API，解析响应中的工具名称、调用 ID 和参数 JSON。它只返回调用请求，不会调用本地函数。

[手动执行入口](../../../../packages/agent-core/src/tools/run-manual-tool-workflow.ts) 按以下顺序工作：

1. 向模型发送用户输入和工具定义。
2. 读取模型返回的工具调用。如果没有调用，直接返回首次响应。
3. 用名称匹配已提供的工具。
4. 解析参数 JSON，并用工具的 Zod Schema 校验。
5. 程序调用工具函数，将结果作为 `role: "tool"` 消息返回模型，并关联原调用 ID。
6. 再调用模型一次，取得最终回答。

```text
用户问题 + 工具定义
        ↓
模型返回 search_attractions(city="杭州")
        ↓
程序检查名称和参数
        ↓
程序运行本地查询函数
        ↓
tool 结果 + 原调用 ID
        ↓
模型生成最终回答
```

模型负责提出调用请求。执行工具的始终是程序。

## 本次真实运行

真实模型从“我喜欢茶文化，杭州有哪些值得去的景点？”识别出杭州，并提出了以下请求：

```json
{"name":"search_attractions","arguments":{"city":"杭州"}}
```

本地程序返回了西湖、灵隐寺和中国茶叶博物馆，随后模型结合用户的茶文化偏好推荐了中国茶叶博物馆和龙井村。

这说明模型根据工具描述选中了查询，但本地景点数据不会因偏好自动过滤。最终回答提到了龙井村和梅家坞，虽然它们不在本地查询结果中。若要限制回答只能使用数据中列出的景点，需要在后续约束模型或由程序整理结果。

## 关键边界

- **JSON Schema 与 Zod 各司其职。** 前者发送给模型，后者在执行前校验实际参数。
- **未知城市是有效查询结果。** 工具返回空列表，不会将其当作异常。
- **工具结果属于对话协议。** assistant 的工具调用消息保留调用 ID，tool 结果引用该 ID。
- **当前只手动跑一轮。** 如果回传结果后模型再次要求工具，当前程序会将该响应作为最终结果返回，不会继续执行。自动循环和最大迭代次数留给后续阶段。
- **兼容 API 的响应格式可能略有不同。** 有些提供方会在工具调用时省略 assistant 的 `content`，适配器将其作为空文本处理。

## 测试

运行 Agent Core 测试和类型检查：

```sh
node --test --import tsx packages/agent-core/test/*.test.ts
npm run typecheck
```

测试覆盖模型工具请求解析、工具消息序列化、参数校验、未知工具拒绝、执行结果回传和无需工具的普通响应。这些测试使用模拟 HTTP 与模型，无需 API 密钥。
