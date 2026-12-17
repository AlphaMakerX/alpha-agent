# Day 6 工作流：顺序链与路由

## 模块

[Day 5](day5.md) 把自然语言变成了旅行需求对象。今天让程序用同样的方法读取模型给出的请求类型，再决定下一步调用哪个函数。

## 功能安排

- [x] 顺序链（Prompt Chaining）依次提取需求、生成行程草稿、检查草稿
- [x] 路由（Routing）把查信息、做规划和闲聊交给不同流程
- [x] 使用 Zod 校验分类和检查结果，拦截无效输出

## 使用方式

在项目根目录的 `.env` 中配置 `LLM_API_KEY`、`LLM_BASE_URL` 和 `LLM_MODEL_ID`。从根目录分别运行下面三条命令，每条命令都会调用真实模型。

```sh
npm run travel-workflow -w @alpha/agent-core -- "杭州有哪些适合品茶的地方？"
npm run travel-workflow -w @alpha/agent-core -- "你好，今天心情不错！"
npm run travel-workflow -w @alpha/agent-core
```

第三条命令使用[示例程序](../../../../packages/agent-core/src/examples/travel-workflow.ts)的默认输入“帮我安排杭州两日游，总预算1500元，喜欢茶文化。”对比第一条和第三条，两次都提到杭州和茶，决定分支的是用户想了解地点还是需要一份行程。

### 一次真实运行的结果

| 输入 | 实际分类 | 调用次数 | 结果摘要 |
| --- | --- | --- | --- |
| 杭州品茶地点咨询 | `information` | 2 | 推荐了龙井村、梅家坞等地点 |
| 分享今天的好心情 | `chat` | 2 | 回应问候，询问发生了什么开心的事 |
| 杭州两日游 | `planning` | 4 | 提取出杭州、2 天、1500 元和茶文化偏好，生成草稿并返回 `{"passed":true,"issues":[]}` |

分类和次数来自验证时的调用记录，CLI 默认只打印最终结果。模型每次生成的内容可能不同。

这次草稿按一人估算了 1180 元，未计入往返杭州的交通费。虽然模型检查通过，但如果用户希望 1500 元覆盖全部行程，还要确认往返费用是否在剩余的 320 元以内。

## 路由如何决定分支

[分类器](../../../../packages/agent-core/src/travel/steps/classify-request.ts) 先让模型输出一个 JSON 对象，例如 `{"type":"planning"}`。[路由 Schema](../../../../packages/agent-core/src/travel/schemas/travel-workflow.ts) 只允许一个 `type` 字段，取值必须是下表中的一种。[工作流入口](../../../../packages/agent-core/src/travel/workflows/run-travel-workflow.ts) 用 `switch (route.type)` 选择对应分支。

| 分类 | 分类后的处理 | 正常完成时的模型调用次数 |
| --- | --- | --- |
| `information` | 使用简洁版旅行助手提示词回答，返回文本 | 2 |
| `chat` | 将原消息交给普通对话 Agent，返回文本 | 2 |
| `planning` | 执行规划顺序链，返回需求、草稿和检查结果 | 4 |

次数包含首次分类。查信息依赖模型已有知识，尚未接入实时搜索。分类提示词约定，当用户既问旅行信息又要求制定行程时，优先规划。

如果模型返回 `{"type":"other"}`，校验会抛错，程序不会进入任何分支。如果模型把行程请求误判为 `chat`，这个值仍能通过校验。判断分类是否符合用户意图还需要用真实问题验证。

## 顺序链如何传递结果

[规划函数](../../../../packages/agent-core/src/travel/workflows/run-planning-workflow.ts) 用三个连续的 `await` 表达步骤间的依赖。

```ts
const requirements = await extractTravelRequirements(model, input);
const draft = await generateItineraryDraft(model, requirements);
const review = await reviewItineraryDraft(model, requirements, draft);
return { requirements, draft, review };
```

1. **提取需求**。复用 Day 5 的提取函数，得到目的地、天数、人民币总预算和偏好。
2. **生成草稿**。把需求对象序列化为 JSON 交给模型，得到按天安排的文本草稿。缺少目的地或天数时，程序在调用生成模型前抛出补充提示。预算和偏好允许为 `null`。
3. **检查草稿**。把原需求和草稿一起交给模型。只看草稿无法判断“两天的安排”是否满足用户要求的天数。

每步都创建独立的 Agent，依赖的数据由代码显式传递。任一步抛错都会中断后续调用。CLI 会打印错误并以退出码 1 结束。补充信息后需要重新提交完整请求，CLI 不保存上次输入。

### 检查未通过时会发生什么

假设用户要求两日游，草稿只安排了一天，可以得到以下检查结果。

```json
{"passed":false,"issues":["要求两天，草稿只安排了一天"]}
```

这次工作流正常完成，调用方可以同时读取 `draft` 和 `review.issues`，程序不会自动重写草稿。若模型返回 `{"passed":false,"issues":[]}`，Zod 的 `refine()` 会拒绝这个自相矛盾的结果。检查通过时问题列表必须为空，未通过时至少要有一条非空说明。

## Workflow 与 Agent 的区别

本例中，模型判断用户意图，代码规定可选路径和每条路径的执行顺序，这就是工作流（Workflow）。即使每一步都调用了项目里的 `Agent` 类，模型也不能自行增加步骤。例如发现预算超支后，程序会直接返回检查结果。

在由模型自主决策的 Agent 中，模型可以在允许的操作范围内选择下一步，例如修改草稿、询问用户能否调整预算，或者结束任务。区分两者时，关键是看谁决定下一步做什么。

规划要等待四次串行请求，草稿既是生成步骤的输出，又是检查步骤的输入，因此会额外消耗时间和 token。路由让简单咨询和闲聊跳过整条规划链。

## 运行测试

在根目录执行以下命令。[工作流测试](../../../../packages/agent-core/test/travel-workflow.test.ts) 使用模拟模型，无需 API 密钥。

```sh
node --test --import tsx packages/agent-core/test/travel-workflow.test.ts
```

测试记录每次调用的消息，检查所选分支、步骤顺序、参数传递和中断行为。模拟回复由测试指定，无法衡量真实模型的分类准确率。
