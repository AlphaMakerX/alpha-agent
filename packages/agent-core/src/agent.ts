/** 消息发送者的角色。 */
export type Role = "system" | "user" | "assistant" | "tool";

/** Agent 与模型之间传递的一条对话消息。 */
export interface Message {
  /** 消息发送者。 */
  role: Role;
  /** 消息正文。 */
  content: string;
}

/** 一次模型调用的 token 用量。 */
export interface ModelUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

/** 带回答和 token 用量的模型结果。 */
export interface ModelResult {
  text: string;
  usage?: ModelUsage;
}

/** 模型适配器，由调用方实现具体的模型服务请求。 */
export interface Model {
  /** 接收完整对话历史，并返回模型生成的文本。 */
  complete(messages: readonly Message[]): Promise<string>;
  /** 可选的带 token 用量结果，用于需要展示调用统计的场景。 */
  completeWithUsage?(messages: readonly Message[]): Promise<ModelResult>;
}

/** 创建 Agent 时需要提供的配置。 */
export interface AgentOptions {
  /** 用于生成回复的模型适配器。 */
  model: Model;
  /** 可选的系统提示词，会作为第一条消息加入对话。 */
  systemPrompt?: string;
  /** 可选的已有消息，用于从历史记录恢复对话。 */
  initialMessages?: readonly Message[];
}

/**
 * 最基础的对话 Agent。
 * 保存当前实例的对话历史，每轮调用一次模型并返回文本回复。
 * 不包含工具调用、自动循环或历史持久化。
 */
export class Agent {
  private readonly model: Model;
  private readonly messages: Message[];

  /** 创建 Agent，并可选地设置系统提示词。 */
  constructor(options: AgentOptions) {
    this.model = options.model;
    this.messages = [
      ...(options.systemPrompt ? [{ role: "system" as const, content: options.systemPrompt }] : []),
      ...(options.initialMessages ?? []),
    ];
  }

  /** 读取当前对话历史。 */
  get history(): readonly Message[] {
    return this.messages;
  }

  /** 清空当前对话，保留系统消息。 */
  clearHistory(): void {
    this.messages.splice(
      0,
      this.messages.length,
      ...this.messages.filter((message) => message.role === "system"),
    );
  }

  /**
   * 提交一条用户消息并获取模型回复。
   * 模型调用失败时会抛出错误，失败的这一轮不会写入历史。
   */
  async run(input: string): Promise<string> {
    const result = await this.runWithUsage(input);
    return result.text;
  }

  /** 提交一条消息，并返回模型回答及 token 用量。 */
  async runWithUsage(input: string): Promise<ModelResult> {
    const userMessage: Message = { role: "user", content: input };
    const result = this.model.completeWithUsage
      ? await this.model.completeWithUsage([...this.messages, userMessage])
      : { text: await this.model.complete([...this.messages, userMessage]), usage: undefined };
    this.messages.push(userMessage, { role: "assistant", content: result.text });
    return result;
  }
}
