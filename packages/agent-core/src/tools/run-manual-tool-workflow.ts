import type { Model, ModelResult, ToolAwareMessage } from "../agent.js";
import type { Tool } from "./tool.js";
import { executeToolCall, toToolDefinition } from "./tool-execution.js";
import type { ToolResultMessage } from "./tool-call.js";

/**
 * 手动一轮工具调用工作流：
 * 1. 把用户输入和工具定义交给模型，让模型决定是否发起 toolCalls；
 * 2. 若有调用，由程序本地执行对应工具（校验参数 → execute）；
 * 3. 把工具结果以 role=tool 消息回传模型，再要一次最终文本回复。
 *
 * 「手动」指只跑这一轮工具调用，不根据 final 里可能再次出现的 toolCalls 自动循环。
 */
export async function runManualToolWorkflow<Input>(
  model: Model,
  input: string,
  tool: Tool<Input>,
): Promise<{
  /** 模型第一轮响应，可能带有 toolCalls。 */
  request: ModelResult;
  /** 本轮本地执行得到的工具结果消息。 */
  toolResults: ToolResultMessage[];
  /** 回传工具结果后的模型最终响应；无工具调用时不存在。 */
  final?: ModelResult;
}> {
  if (!model.completeWithTools) {
    throw new Error("当前模型适配器不支持工具调用");
  }

  // 把工具契约转成 OpenAI 兼容的 function 定义，供模型选择调用
  const definition = toToolDefinition(tool);
  const userMessage = { role: "user" as const, content: input };
  // 第一轮：模型可读工具定义，返回文本和/或 toolCalls
  const request = await model.completeWithTools([userMessage], [definition]);
  const toolCalls = request.toolCalls ?? [];

  // 模型未请求工具，直接返回第一轮结果
  if (toolCalls.length === 0) {
    return { request, toolResults: [] };
  }

  // 拼出完整对话：用户 → 带 toolCalls 的 assistant → 各次工具结果
  const messages: ToolAwareMessage[] = [
    userMessage,
    { role: "assistant", content: request.text || null, toolCalls },
  ];
  const toolResults: ToolResultMessage[] = [];
  for (const toolCall of toolCalls) {
    // 按 toolCall.name / arguments 校验并执行；只支持传入的那一个 tool
    const result = await executeToolCall(toolCall, tool);
    toolResults.push(result);
    messages.push(result);
  }

  // 第二轮：模型基于工具结果生成最终回复（此处不再自动继续工具循环）
  const final = await model.completeWithTools(messages, [definition]);
  return { request, toolResults, final };

}
