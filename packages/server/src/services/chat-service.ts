import { Agent, ChatGPTModel, type Message, type Model } from "@alpha/agent-core";
import "../env";
import type { MessageStore } from "../repositories/message-repository";

/** 组合对话历史与 Agent 模型调用。 */
export class ChatService {
  constructor(
    private readonly messageRepository: MessageStore,
    private readonly createModel: () => Model = () => new ChatGPTModel(),
  ) {}

  /** 读取当前聊天记录，不包含系统提示词。 */
  async getHistory(): Promise<Pick<Message, "role" | "content">[]> {
    const storedMessages = await this.messageRepository.list();
    return storedMessages.map(({ role, content }) => ({ role, content }));
  }

  /** 生成一次回复，并持久化这一轮对话。 */
  async send(input: string): Promise<string> {
    const history = await this.getHistory();
    const agent = new Agent({
      model: this.createModel(),
      initialMessages: history,
    });

    const reply = await agent.run(input);
    await this.messageRepository.createTurn(input, reply);
    return reply;
  }

  /** 清除当前聊天线程的持久化消息。 */
  async clearHistory(): Promise<void> {
    await this.messageRepository.clear();
  }
}
