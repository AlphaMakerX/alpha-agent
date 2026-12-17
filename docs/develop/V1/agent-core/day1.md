# Day 1 环境与第一次模型调用

## 模块

环境与配置、模型调用。

## 功能安排

- [x] 建立 TypeScript 工程
- [x] 使用 `.env` 配置模型 API Key
- [x] 使用 `.env` 配置模型 Base URL 和模型名称
- [x] 完成一次 Chat Completions 模型调用
- [x] 在 CLI 打印模型回答
- [x] 在 CLI 打印输入、输出和总 token 用量
- [x] 为模型响应和缺少配置的情况增加测试

## 概念安排

- [x] 理解 LLM 的基本作用
- [x] 理解一次模型调用的输入和输出
- [x] 理解 Agent 与环境之间的基本关系
- [x] 理解感知、思考、行动的基础流程

## 使用方式

在根目录配置 `.env` 后运行：

```sh
npm run cli
```

输入 `/exit` 或 `/quit` 退出。每轮对话会打印回答和 token 用量。
