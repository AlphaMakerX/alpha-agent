# Day 7 工作流：并行与评估优化

## 学习目标

[Day 6](day6.md) 用顺序链生成并检查一份行程。今天分别解决两个问题。

- [x] 用户想比较不同风格的行程时，并行生成多个候选方案，再汇总比较。
- [x] 用户只需要一份方案时，按明确标准评分，未达标就根据反馈重写，并限制重写次数。
- [x] 复盘前七天形成的代码结构，比较各流程的成本和适用场景。

## 先运行两个示例

在仓库根目录的 `.env` 配置 `LLM_API_KEY`、`LLM_BASE_URL` 和 `LLM_MODEL_ID`。下面两条命令分别运行[示例程序](../../../../packages/agent-core/src/examples/plan-itinerary.ts)中的独立流程，都会调用真实模型。省略输入时默认使用“杭州一日游，总预算300元，喜欢茶文化。”

```sh
npm run parallel-planning -w @alpha/agent-core
npm run optimize-itinerary -w @alpha/agent-core -- "杭州一日游，总预算10元，喜欢西湖游船和龙井品茶。"
```

两个入口直接接收旅行规划请求，跳过 Day 6 的分类器。缺少目的地或天数时，草稿生成步骤会提示补充。原来的 `travel-workflow` 命令仍然运行 Day 6 的路由流程。

## 并行生成与汇总

[并行工作流](../../../../packages/agent-core/src/travel/workflows/run-parallel-planning-workflow.ts) 只提取一次需求。三份草稿都依赖这份需求，彼此没有依赖，因此可以同时开始。

```ts
const candidates = await Promise.all(
  itineraryStyles.map(async (style) => ({
    style,
    draft: await generateItineraryDraft(model, requirements, style),
  })),
);
const summary = await summarizeItineraries(model, requirements, candidates);
```

`map` 启动三个异步任务，`Promise.all` 等待它们全部完成。即使深度体验型最先返回，结果数组仍按经济型、舒适型、深度体验型排列。任一生成任务失败都会跳过汇总，已经发出的其他请求仍可能完成并产生费用。

返回对象中的 `requirements` 是原始需求，`candidates` 保留每份草稿及其风格，`summary` 是[汇总步骤](../../../../packages/agent-core/src/travel/steps/summarize-itineraries.ts)给出的比较和推荐。阅读汇总时，先看各方案是否覆盖相同的费用项目，再比较总价。

## 评估与优化

[优化工作流](../../../../packages/agent-core/src/travel/workflows/run-optimization-workflow.ts) 先提取需求、生成首稿、评估首稿。之后由程序判断是否需要重写。

```ts
while (evaluation.score < itineraryPassingScore && rewrites < maxRewrites) {
  draft = await rewriteItinerary(model, requirements, draft, evaluation.issues);
  rewrites++;
  evaluation = await evaluateItinerary(model, requirements, draft);
}
```

[重写步骤](../../../../packages/agent-core/src/travel/steps/rewrite-itinerary.ts) 同时接收原始需求、当前草稿和本轮反馈。每次重写后都要[重新评分](../../../../packages/agent-core/src/travel/steps/evaluate-itinerary.ts)，确保返回的评分对应最终草稿。

### 如何评分

[评估提示词](../../../../packages/agent-core/src/travel/prompts/travel-assistant.ts) 要求模型从 100 分开始，每项最多扣一次。

| 问题 | 扣分 |
| --- | ---: |
| 目的地错误 | 30 |
| 天数不符 | 20 |
| 超预算、缺少总费用估算或明细与总额矛盾 | 20 |
| 忽略明确偏好 | 10 |
| 活动时间冲突或交通衔接明显不可行 | 20 |

[评分 Schema](../../../../packages/agent-core/src/travel/schemas/travel-workflow.ts) 要求 `score` 是 0 到 100 的整数，`issues` 为问题列表。低于 85 分时必须提供至少一条非空反馈。模型负责判断问题与打分，程序校验结构和分数范围，不会独立查证票价或重新计算扣分。

### 什么时候停止

- **达到 85 分**就返回，即使仍有轻微问题。例如只忽略一项偏好可能得 90 分。
- **已重写两次**就停止，首稿不计入重写次数。即使分数下降，也会返回最后一稿和对应的反馈。
- **模型调用失败或评分格式无效**时直接抛错。重写只处理行程质量问题。

结果包含 `requirements`、`draft`、`evaluation` 和 `rewrites`。判断是否达标应读取 `evaluation.score`。仅凭 `rewrites === 2` 无法区分最后一次刚好达标和仍未达标。

## 运行观察

### 并行流程

完整运行默认示例时，模型提取到杭州、一天、总预算 300 元和茶文化偏好。汇总给出以下一人出游的估算。

| 风格 | 预计费用 | 主要取舍 |
| --- | ---: | --- |
| 经济型 | 185 元 | 预算余量最大 |
| 舒适型 | 265 元 | 交通更舒适，剩余预算较少 |
| 深度体验型 | 245 元 | 侧重茶农交流、品茶和茶园探索 |

汇总推荐了深度体验型，理由是它更符合茶文化偏好。输入没有说明人数，模型按一人估算。如果多人共用 300 元总预算，就需要重新核算，不能直接沿用推荐。

### 优化流程

完整运行上面的 10 元预算示例时，模型建议自带茶叶，游船以现场能否找到预算内的线路为条件，否则改为岸边观船。首稿得到 100 分，重写 0 次。这里的高分无法保证用户能坐上游船。如果游船是必选项目，就需要把它作为必须满足的条件单独核对。

为验证重写路径，另一次实验固定了杭州一日游、预算 300 元、喜欢茶文化的需求和一份 600 元的首稿。评分、重写和复评均使用真实模型。

| 轮次 | 估算费用 | 得分 | 观察 |
| --- | ---: | ---: | --- |
| 固定首稿 | 600 元 | 80 | 模型指出超支，建议降低品茶费用、用公共交通替代打车 |
| 第一次重写 | 220 元 | 100 | 修改后达到阈值，结束循环 |

修订稿按一人估算，不含往返杭州的交通费用。模型输出具有随机性，以上记录仅代表当次运行。

## 成本与选择

下表按成功完成一次请求计算，均未包含分类器。

| 流程 | 模型调用次数 | 依次等待的阶段数 |
| --- | ---: | ---: |
| Day 6 规划顺序链 | 3 | 3 |
| Day 7 三份并行草稿和汇总 | 5 | 3 |
| Day 7 首稿达标 | 3 | 3 |
| Day 7 重写一次 | 5 | 5 |
| Day 7 重写两次 | 7 | 7 |

并行阶段需要等待最慢的草稿，实际延迟还受服务限流影响。汇总时三份草稿都会再次作为输入，重写和复评也要反复读取草稿。调用次数可以估算工作量，精确成本还要考虑模型单价和输入、输出 token 数。

先选能解决问题的最简单流程。只要一份草稿时，顺序链容易维护。需要比较多种选择时，再付出生成与汇总的成本。评价标准明确、反馈能指导修改时，有限循环才有价值。把两个流程分开，可以独立测试，避免每个请求都承担全部成本。

## 前七天的代码结构复盘

| 位置 | 职责 |
| --- | --- |
| [agent.ts](../../../../packages/agent-core/src/agent.ts)、[models/](../../../../packages/agent-core/src/models/) | 管理消息、调用模型、处理流式输出和用量 |
| [cli.ts](../../../../packages/agent-core/src/cli.ts)、[examples/](../../../../packages/agent-core/src/examples/) | 分别提供交互式对话和可单独运行的学习示例 |
| [structured-output/](../../../../packages/agent-core/src/structured-output/) | 复用 Day 5 的 JSON 解析和 Zod 校验逻辑 |
| [travel/prompts/](../../../../packages/agent-core/src/travel/prompts/)、[travel/schemas/](../../../../packages/agent-core/src/travel/schemas/) | 约定任务、字段和校验规则 |
| [travel/steps/](../../../../packages/agent-core/src/travel/steps/) | 独立执行提取、生成、检查、分类、汇总、评分和重写 |
| [travel/workflows/](../../../../packages/agent-core/src/travel/workflows/) | 决定执行顺序、选择分支、等待并行任务、控制循环 |
| [index.ts](../../../../packages/agent-core/src/index.ts) | 统一导出供调用方使用的函数和类型 |

例如调整评分标准时，先看提示词和 Schema。调整最大重写次数时，只需要看优化工作流。Day 6 和 Day 7 共用提取与生成步骤，保留各自的检查结果格式。当前不需要再引入通用工作流框架。

## 运行测试

以下测试使用模拟模型，无需 API 密钥。

```sh
node --test --import tsx packages/agent-core/test/parallel-planning-workflow.test.ts packages/agent-core/test/itinerary-evaluation.test.ts packages/agent-core/test/optimization-workflow.test.ts
```

重点观察三个场景。让候选草稿倒序完成，检查风格是否对应。让首稿恰好得到 85 分，确认没有额外调用。让三轮评分依次为 60、80、60，确认程序按上限停止并返回最后一稿。
