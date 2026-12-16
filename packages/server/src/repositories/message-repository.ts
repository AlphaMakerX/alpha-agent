import { asc } from "drizzle-orm";
import { database } from "../database/client";
import { messages, type StoredMessage } from "../database/schema";

/** 聊天消息存储契约，供业务层和测试替身使用。 */
export interface MessageStore {
  list(): Promise<StoredMessage[]>;
  createTurn(userMessage: string, assistantMessage: string): Promise<StoredMessage[]>;
  clear(): Promise<void>;
  close?(): Promise<void>;
}

/** 负责聊天消息的 PostgreSQL 读写。 */
export class MessageRepository implements MessageStore {
  /** 按创建顺序读取聊天记录。 */
  async list(): Promise<StoredMessage[]> {
    return database.db.select().from(messages).orderBy(asc(messages.createdAt), asc(messages.id));
  }

  /** 原子保存完整的一轮用户提问和助手回复。 */
  async createTurn(userMessage: string, assistantMessage: string): Promise<StoredMessage[]> {
    return database.db.insert(messages).values([
      { role: "user", content: userMessage },
      { role: "assistant", content: assistantMessage },
    ]).returning();
  }

  /** 清空当前单线程聊天记录。 */
  async clear(): Promise<void> {
    await database.db.delete(messages);
  }

  /** 关闭底层 PostgreSQL 连接池。 */
  async close(): Promise<void> {
    await database.close();
  }
}
