# Agent Core V1 学习与实现计划

## 目标

用最小的 Agent Core 完成消息、系统指令和模型调用基础，为后续工具调用、记忆和多步执行打基础。

## 进度

- [x] Day 1 环境与第一次模型调用
- [x] Day 2 消息与系统指令
- [x] [Day 5 结构化输出](day5.md)
- [x] [Day 6 顺序链与路由](day6.md)
- [x] [Day 7 并行与评估优化](day7.md)
- [x] [Day 8 第一个工具](day8.md)
- [x] [Day 9 多工具与工具执行细节](day9.md)
- [x] [Day 10 Agent 循环](day10.md)
- [x] [Day 11 ToolLoopAgent 与循环控制](day11.md)
- [x] [Day 9 多工具与工具执行细节](day9.md)
- [x] [Day 10 Agent 循环](day10.md)

## 当前实现位置

- Agent 核心位于 `packages/agent-core/src/agent.ts`
- ChatGPT 模型适配器位于 `packages/agent-core/src/models/chatgpt-model.ts`
- Day 2 系统指令位于 `packages/agent-core/src/travel/prompts/travel-assistant.ts`
- Day 2 对比示例位于 `packages/agent-core/src/examples/compare-prompts.ts`
