import type { Model, ModelResult, ToolAwareMessage } from "../agent.js";
import { reactTravelAssistantPrompt } from "../travel/prompts/travel-assistant.js";
import type { Tool } from "./tool.js";
import { executeToolCall, toToolDefinition, ToolCallInputError } from "./tool-execution.js";
import type { ToolCallRequest, ToolChoice, ToolDefinition, ToolResultMessage } from "./tool-call.js";

/** 循环过程中可观察的轨迹事件，便于打印或调试。 */
export type ReActTraceEvent =
  | { type: "model_call"; step: number }
  | { type: "tool_requests"; step: number; calls: ToolCallRequest[] }
  | { type: "tool_result"; step: number; toolCallId: string; name: string; content: string }
  | { type: "tool_error"; step: number; toolCallId: string; name: string; content: string }
  | { type: "final_answer"; step: number; text: string }
  | { type: "max_steps"; step: number; pendingToolCalls: ToolCallRequest[] };

export interface ReActLoopOptions {
  /** 最多调用模型的次数，每次模型调用算一步。 */
  maxSteps?: number;
  /** 首轮模型调用使用的工具选择方式；后续步固定为 auto。 */
  toolChoice?: ToolChoice;
  /** 每次循环事件发生时调用，用于打印运行轨迹。 */
  onTrace?: (event: ReActTraceEvent) => void;
}

export interface ReActLoopResult {
  /** 实际跑了多少步（多少次模型调用）。 */
  steps: number;
  /** final_answer：模型未再要工具；max_steps：步数用尽时尚有未执行的工具请求。 */
  stopReason: "final_answer" | "max_steps";
  /** 最终文本回复；因步数上限中止时为 null。 */
  final: ModelResult | null;
  /** 步数用尽时模型仍请求但未执行的工具调用；正常结束为空数组。 */
  pendingToolCalls: ToolCallRequest[];
  /** 完整事件轨迹。 */
  trace: ReActTraceEvent[];
}

/**
 * ReAct 多轮工具循环（Reason → Act → Observe）：
 * 1. 调用模型（Reason），可能返回文本和/或 toolCalls；
 * 2. 若有 toolCalls，本地执行工具（Act），把结果以 role=tool 追加进对话（Observe）；
 * 3. 带着观察结果再次调用模型，直到无工具请求（最终答案）或达到 maxSteps。
 *
 * 与 runManualToolWorkflow 的区别：这里支持多工具、多轮自动循环；
 * 参数类错误会写成可重试的观察结果继续循环，而不是直接中断。
 */
export async function runReActLoop(
  model: Model,
  input: string,
  tools: readonly Tool<unknown>[],
  options: ReActLoopOptions = {},
): Promise<ReActLoopResult> {
  if (!model.completeWithTools) throw new Error("当前模型适配器不支持工具调用");

  const maxSteps = options.maxSteps ?? 8;
  if (!Number.isInteger(maxSteps) || maxSteps < 1) {
    throw new Error("maxSteps 必须是正整数");
  }

  // 按名称索引工具，便于根据模型返回的 toolCall.name 查找
  const toolMap = new Map(tools.map((tool) => [tool.name, tool]));
  if (toolMap.size !== tools.length) throw new Error("工具名称不能重复");

  const choice = options.toolChoice ?? "auto";
  const forcedName = typeof choice === "object" ? choice.function.name : undefined;
  if (forcedName && !toolMap.has(forcedName)) {
    throw new Error(`强制选择的工具未注册：${forcedName}`);
  }
  if (choice === "required" && tools.length === 0) {
    throw new Error("required 模式至少需要注册一个工具");
  }

  const definitions: ToolDefinition[] = tools.map(toToolDefinition);
  // 对话上下文会跨步累积：system → user → assistant/toolCalls → tool → …
  const messages: ToolAwareMessage[] = [
    { role: "system", content: reactTravelAssistantPrompt },
    { role: "user", content: input },
  ];
  const trace: ReActTraceEvent[] = [];
  const emit = (event: ReActTraceEvent) => {
    trace.push(event);
    options.onTrace?.(event);
  };

  for (let step = 1; step <= maxSteps; step++) {
    emit({ type: "model_call", step });
    // 仅首轮应用外部 toolChoice；后续步交给模型自行决定是否继续调工具
    const response = await model.completeWithTools(
      messages,
      definitions,
      step === 1 ? choice : "auto",
    );
    const calls = response.toolCalls ?? [];

    // 仅校验首轮是否遵守 toolChoice 约束
    if (choice === "required" && step === 1 && calls.length === 0) {
      throw new Error("模型未按 required 模式发起工具调用");
    }
    if (forcedName && step === 1 && !calls.some((call) => call.name === forcedName)) {
      throw new Error(`模型未调用被强制选择的工具：${forcedName}`);
    }
    if (forcedName && step === 1 && calls.some((call) => call.name !== forcedName)) {
      throw new Error(`模型调用了非强制选择的工具：${forcedName}`);
    }
    if (choice === "none" && step === 1 && calls.length > 0) {
      throw new Error("模型在 none 模式下仍返回了工具调用");
    }

    // 无工具请求 → 视为最终答案，结束循环
    if (calls.length === 0) {
      emit({ type: "final_answer", step, text: response.text });
      return {
        steps: step,
        stopReason: "final_answer",
        final: response,
        pendingToolCalls: [],
        trace,
      };
    }

    emit({ type: "tool_requests", step, calls });
    // 最后一步仍要工具：不再执行，把未完成的调用留给调用方
    if (step === maxSteps) {
      emit({ type: "max_steps", step, pendingToolCalls: calls });
      return {
        steps: step,
        stopReason: "max_steps",
        final: null,
        pendingToolCalls: calls,
        trace,
      };
    }

    // Act：先记下模型的工具请求，再逐个执行
    messages.push({
      role: "assistant",
      content: response.text || null,
      toolCalls: calls,
    });

    for (const request of calls) {
      try {
        const tool = toolMap.get(request.name);
        if (!tool) throw new ToolCallInputError(`未找到工具：${request.name}`);
        const result = await executeToolCall(request, tool);
        // Observe：工具成功结果回写对话
        messages.push(result);
        emit({
          type: "tool_result",
          step,
          toolCallId: request.id,
          name: request.name,
          content: result.content,
        });
      } catch (error) {
        // 仅参数/名称类错误可重试：写成观察结果让模型下一轮纠正；其他错误直接抛出
        if (!(error instanceof ToolCallInputError)) throw error;
        const observation: ToolResultMessage = {
          role: "tool",
          toolCallId: request.id,
          content: JSON.stringify({
            error: error.message,
            retryable: true,
            attemptsRemaining: maxSteps - step,
          }),
        };
        messages.push(observation);
        emit({
          type: "tool_error",
          step,
          toolCallId: request.id,
          name: request.name,
          content: observation.content,
        });
      }
    }
  }

  throw new Error("ReAct 循环异常结束");
}
