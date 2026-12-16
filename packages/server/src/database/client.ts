import "../env";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/** 惰性初始化数据库连接，避免 CLI、测试或构建阶段强制连接数据库。 */
class Database {
  private connection?: PostgresJsDatabase<typeof schema>;
  private sql?: ReturnType<typeof postgres>;

  get db(): PostgresJsDatabase<typeof schema> {
    if (!this.connection) {
      const databaseUrl = process.env.DATABASE_URL;
      if (!databaseUrl) throw new Error("请在 .env 中设置 DATABASE_URL");
      this.sql = postgres(databaseUrl);
      this.connection = drizzle(this.sql, { schema });
    }
    return this.connection;
  }

  async close(): Promise<void> {
    await this.sql?.end();
    this.sql = undefined;
    this.connection = undefined;
  }
}

export const database = new Database();
