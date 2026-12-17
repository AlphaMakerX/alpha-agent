# Day 2 消息与系统指令

## 模块

消息与提示。

## 功能安排

- [x] 用消息列表保存对话上下文
- [x] 支持 `system` 消息
- [x] 支持 `user` 消息
- [x] 支持 `assistant` 消息
- [x] 预留 `tool` 消息类型
- [x] 为旅行助手编写系统指令
- [x] 在系统指令中定义角色、能力边界和回答风格
- [x] 提供两套系统指令进行回答对比
- [x] 增加消息和系统指令测试

## 消息角色

当前消息角色定义在 `packages/agent-core/src/agent.ts`：

```ts
type Role = "system" | "user" | "assistant" | "tool";
```

`tool` 目前只作为消息类型预留，工具注册、调用和结果回传放到后续阶段。

## 旅行助手系统指令

系统指令文件位于 `packages/agent-core/src/travel/prompts/travel-assistant.ts`，包含简洁版和详细版两种提示词。

它们分别约束旅行助手的回答重点：

- 简洁版优先给出结论和短要点
- 详细版补充假设、风险和待确认信息
- 两个版本都要求标明实时信息需要通过官方渠道核实

## 对比方式

使用同一个问题分别调用两套系统指令：

```sh
npm run compare-prompts --workspace @alpha/agent-core
```

也可以传入自己的问题：

```sh
npm run compare-prompts --workspace @alpha/agent-core -- "我带孩子去京都四天，怎么安排？"
```

比较时关注角色设定、回答结构、边界提醒和语气变化。



&nbsp;

&nbsp;

&nbsp;
