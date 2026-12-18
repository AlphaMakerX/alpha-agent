import {
  hasToolCall,
  isStepCount,
  ToolLoopAgent,
  type LanguageModel,
  type PrepareStepFunction,
  type StoppedBy,
  type ToolChoice,
} from "ai";
import { reactTravelAssistantPrompt } from "../travel/prompts/travel-assistant.js";
import {
  vercelCalculateAttractionDistanceTool,
  vercelSearchAttractionsTool,
} from "./travel-tools.js";

/** Day 11 使用的两个本地旅行工具。 */
export const vercelTravelTools = {
  search_attractions: vercelSearchAttractionsTool,
  calculate_attraction_distance: vercelCalculateAttractionDistanceTool,
};

export type VercelTravelToolName = keyof typeof vercelTravelTools;

export type VercelToolLoopTraceEvent =
  | {
      type: "prepare_step";
      stepNumber: number;
      activeTools: VercelTravelToolName[];
      toolChoice: string;
      model: string;
    }
  | {
      type: "step_end";
      stepNumber: number;
      text: string;
      toolCalls: Array<{ id: string; name: string; input: unknown }>;
      toolResults: Array<{ id: string; name: string; output: unknown }>;
    }
  | {
      type: "finished";
      stoppedBy: StoppedBy;
      stopReason: VercelToolLoopResult["stopReason"];
      steps: number;
    };

export interface VercelToolLoopOptions {
  /** 最多执行的模型步骤，默认 8。 */
  maxSteps?: number;
  /** 调用该工具后停止。 */
  stopAfterTool?: VercelTravelToolName;
  /** 每一步调用前可调整模型或可用工具。 */
  prepareStep?: PrepareStepFunction<typeof vercelTravelTools>;
  /** 接收每一步的公开轨迹，不包含隐藏思维过程。 */
  onTrace?: (event: VercelToolLoopTraceEvent) => void;
}

export interface VercelToolLoopResult {
  text: string;
  steps: number;
  stoppedBy: StoppedBy;
  stopReason: "model" | "max_steps" | "tool_call" | "tool-without-execute" | "approval";
  trace: VercelToolLoopTraceEvent[];
  /** SDK 返回的完整结果，包含工具调用、用量和逐步信息。 */
  result: Awaited<ReturnType<ReturnType<typeof createVercelTravelAgent>["generate"]>>;
}

function getToolChoiceLabel(toolChoice: ToolChoice<typeof vercelTravelTools> | undefined) {
  if (toolChoice === undefined) return "auto";
  if (typeof toolChoice === "string") return toolChoice;
  return `tool:${toolChoice.toolName}`;
}

/** 创建一个使用 Vercel AI SDK ToolLoopAgent 的旅行助手。 */
export function createVercelTravelAgent(
  model: LanguageModel,
  options: Pick<VercelToolLoopOptions, "maxSteps" | "stopAfterTool" | "prepareStep"> = {},
) {
  const maxSteps = options.maxSteps ?? 8;
  if (!Number.isInteger(maxSteps) || maxSteps < 1) throw new Error("maxSteps 必须是正整数");
  if (options.stopAfterTool && !(options.stopAfterTool in vercelTravelTools)) {
    throw new Error(`未知的停止工具：${options.stopAfterTool}`);
  }

  return new ToolLoopAgent({
    model,
    instructions: reactTravelAssistantPrompt,
    tools: vercelTravelTools,
    stopWhen: [
      isStepCount(maxSteps),
      ...(options.stopAfterTool ? [hasToolCall(options.stopAfterTool)] : []),
    ],
    prepareStep: options.prepareStep,
  });
}

/** 用 ToolLoopAgent 执行一次旅行工具循环，并记录停止原因。 */
export async function runVercelTravelToolLoop(
  model: LanguageModel,
  input: string,
  options: VercelToolLoopOptions = {},
): Promise<VercelToolLoopResult> {
  const trace: VercelToolLoopTraceEvent[] = [];
  const emit = (event: VercelToolLoopTraceEvent) => {
    trace.push(event);
    options.onTrace?.(event);
  };
  const prepareStep: PrepareStepFunction<typeof vercelTravelTools> = async (args) => {
    const prepared = await options.prepareStep?.(args);
    const activeTools = prepared?.activeTools ?? Object.keys(vercelTravelTools) as VercelTravelToolName[];
    const model = prepared?.model ?? args.model;
    emit({
      type: "prepare_step",
      stepNumber: args.stepNumber,
      activeTools: [...activeTools],
      toolChoice: getToolChoiceLabel(prepared?.toolChoice),
      model: typeof model === "string" ? model : `${model.provider}/${model.modelId}`,
    });
    return { ...prepared, activeTools };
  };
  const agent = createVercelTravelAgent(model, {
    maxSteps: options.maxSteps,
    stopAfterTool: options.stopAfterTool,
    prepareStep,
  });
  const result = await agent.generate({
    prompt: input,
    onStepEnd(step) {
      emit({
        type: "step_end",
        stepNumber: step.stepNumber,
        text: step.text,
        toolCalls: step.toolCalls.map(({ toolCallId, toolName, input: toolInput }) => ({
          id: toolCallId,
          name: toolName,
          input: toolInput,
        })),
        toolResults: step.toolResults.map(({ toolCallId, toolName, output }) => ({
          id: toolCallId,
          name: toolName,
          output,
        })),
      });
    },
  });

  const stoppedBy = result.stoppedBy ?? "model";
  const maxSteps = options.maxSteps ?? 8;
  const stopReason: VercelToolLoopResult["stopReason"] = stoppedBy === "stop-condition"
    ? result.steps.length >= maxSteps
      ? "max_steps"
      : options.stopAfterTool && result.finalStep.toolCalls.some((call) => call.toolName === options.stopAfterTool)
        ? "tool_call"
        : "max_steps"
    : stoppedBy;
  emit({ type: "finished", stoppedBy, stopReason, steps: result.steps.length });
  return { text: result.text, steps: result.steps.length, stoppedBy, stopReason, trace, result };
}
