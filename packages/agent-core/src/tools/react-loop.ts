import type { Model, ModelResult, ToolAwareMessage } from "../agent.js";
import { reactTravelAssistantPrompt } from "../travel/prompts/travel-assistant.js";
import type { Tool } from "./tool.js";
import { executeToolCall, toToolDefinition, ToolCallInputError } from "./tool-execution.js";
import type { ToolCallRequest, ToolChoice, ToolDefinition, ToolResultMessage } from "./tool-call.js";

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
  /** 首轮模型调用使用的工具选择方式。 */
  toolChoice?: ToolChoice;
  /** 每次循环事件发生时调用，用于打印运行轨迹。 */
  onTrace?: (event: ReActTraceEvent) => void;
}

export interface ReActLoopResult {
  steps: number;
  stopReason: "final_answer" | "max_steps";
  final: ModelResult | null;
  pendingToolCalls: ToolCallRequest[];
  trace: ReActTraceEvent[];
}

/** 不使用 Agent 类，手动驱动模型、工具执行和观察结果之间的循环。 */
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
    const response = await model.completeWithTools(
      messages,
      definitions,
      step === 1 ? choice : "auto",
    );
    const calls = response.toolCalls ?? [];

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
        messages.push(result);
        emit({
          type: "tool_result",
          step,
          toolCallId: request.id,
          name: request.name,
          content: result.content,
        });
      } catch (error) {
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
