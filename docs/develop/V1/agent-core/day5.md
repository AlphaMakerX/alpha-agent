# Day 5 结构化输出

## 模块

结构化输出。把用户的一句话转换成程序可以读取和校验的旅行需求对象。

## 功能安排

- [x] 用模型提取目的地、天数、预算和偏好
- [x] 用 Zod Schema 校验字段、类型和取值范围
- [x] 区分 JSON 解析失败和字段校验失败，给出错误提示

## 使用方式

在项目根目录的 `.env` 中配置好 `LLM_API_KEY`、`LLM_BASE_URL` 和 `LLM_MODEL_ID`，然后在根目录运行示例。每次运行都会调用一次模型。

```sh
npm run extract-travel --workspace @alpha/agent-core
```

默认输入是“去杭州玩三天，总预算两千元，喜欢茶文化和徒步。”一次实际运行得到了以下结果。

```json
{
  "destination": "杭州",
  "days": 3,
  "budget": 2000,
  "preferences": ["茶文化", "徒步"]
}
```

再试一条信息不完整的输入。

```sh
npm run extract-travel --workspace @alpha/agent-core -- "想去西安玩四天，预算还没定。"
```

```json
{
  "destination": "西安",
  "days": 4,
  "budget": null,
  "preferences": null
}
```

观察两次结果。模型把中文数量转换成了数字。第二次用户没有给出预算和偏好，这两个字段仍然存在，值为 `null`。

## 四个字段如何约定

[旅行需求 Schema](../../../../packages/agent-core/src/travel/schemas/travel-requirements.ts) 使用 `z.strictObject()`，要求四个字段全部出现，并拒绝额外字段。每个字段都允许用 `null` 表示未知。

| 字段 | 已知时的取值 | 示例 |
| --- | --- | --- |
| `destination` | 去除首尾空白后非空的目的地字符串 | `"杭州"` |
| `days` | 正整数 | `3` |
| `budget` | 非负数，表示本次旅行的人民币总预算 | `2000` |
| `preferences` | 字符串数组，每一项去除首尾空白后都不能为空 | `["茶文化", "徒步"]` |

`null` 和具体值表达的意思不同。“预算还没定”对应 `null`，填 `0` 就会把未知预算误记为零元。用户明确说“没有特别偏好”时填 `[]`，没有提到偏好时填 `null`。

## 为什么要校验模型输出

[提取提示词](../../../../packages/agent-core/src/travel/prompts/travel-assistant.ts) 中的 `travelRequirementsPrompt` 要求模型只返回 JSON，并给出了完整和部分需求的示例。模型仍可能把天数写成字符串。

```json
{"destination":"杭州","days":"3","budget":2000,"preferences":null}
```

这段文本能通过 `JSON.parse()`。但如果直接计算 `days + 1`，JavaScript 会拼接字符串，得到 `"31"`。用数字 `3` 计算才会得到 `4`。

[提取函数](../../../../packages/agent-core/src/travel/steps/extract-travel-requirements.ts) 分三步处理这样的输入。

1. `Agent.run(input)` 使用提取提示词处理当前这一条消息，获得模型回复文本。每次提取都创建新的 Agent，不读取聊天历史。
2. `JSON.parse(text)` 检查 JSON 语法。解析得到的值先声明为 `unknown`，因为合法 JSON 也可能是数组、数字或字段错误的对象。
3. `travelRequirementsSchema.safeParse(data)` 在运行时检查数据。上例会在 `days` 处失败。成功时返回 `result.data`，其中包含经过 Schema 处理的值，例如已去除首尾空白的目的地。

TypeScript 的 `TravelRequirements` 由 `z.infer<typeof travelRequirementsSchema>` 推导，供编译器检查调用方如何使用结果。直接写 `as TravelRequirements` 会跳过实际检查，运行时的 `"3"` 仍然是字符串。

校验也有边界。用户说“三天”，模型却填了数字 `5`，它仍是合法的正整数。Schema 能检查结构与取值范围，无法证明提取结果符合原意。

## 如何定位错误

| 情况 | 提取函数的行为 |
| --- | --- |
| 模型请求失败 | 原样抛出模型调用错误 |
| 模型返回普通文本或带 Markdown 围栏的 JSON | 抛出“模型输出不是合法的 JSON” |
| JSON 合法，但天数为负数或偏好中含空白项 | 抛出“旅行需求校验失败”，并指出 `days` 或 `preferences[0]` 等位置 |

[命令行示例](../../../../packages/agent-core/src/examples/extract-travel.ts) 将错误提示写入标准错误流，退出码为 `1`。要稳定地复现错误，可以运行[提取函数单元测试](../../../../packages/agent-core/test/extract-travel-requirements.test.ts)。测试使用模拟模型，无需 API 密钥。

```sh
node --test --import tsx packages/agent-core/test/extract-travel-requirements.test.ts
```

## 如何与工具调用组合

假设后续接入一个计算日均预算的工具，它需要总预算和旅行天数。西安示例通过了旅行需求校验，但预算仍是 `null`。这时应先询问预算，避免把未知金额当成零元。

下面的伪代码展示调用前的判断。当前项目尚未接入这个工具。

```ts
const { days, budget } = await extractTravelRequirements(model, input);

if (days === null) return "计划旅行几天？";
if (budget === null) return "这次旅行的总预算是多少元？";

return calculateDailyBudget({ days, budget });
```

这里显式判断 `budget === null`，可以保留有效的零元预算。旅行需求 Schema 负责描述用户已经提供的信息，具体工具再根据自己的参数要求决定能否执行。
