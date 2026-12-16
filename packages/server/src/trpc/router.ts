import { initTRPC, TRPCError } from "@trpc/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { sessionDurationSeconds } from "../auth/session";
import { MessageRepository } from "../repositories/message-repository";
import { ChatService } from "../services/chat-service";

export interface RouterContext {
  sessionToken?: string;
  isSessionTokenValid: (token: string | undefined, password: string) => boolean;
  createSessionToken: (password: string) => string;
  setSessionToken?: (token: string, maxAge: number) => void;
  clearSession?: () => void;
  sessionDurationSeconds: number;
  webPassword: string;
}

/** 根据 HTTP 适配层传入的会话信息创建 tRPC 路由。 */
export function createRouter() {
  const t = initTRPC.context<RouterContext>().create();
  const chatService = new ChatService(new MessageRepository());

  const authenticatedProcedure = t.procedure.use(async ({ ctx, next }) => {
    if (!ctx.isSessionTokenValid(ctx.sessionToken, ctx.webPassword)) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "请先登录。" });
    }
    return next();
  });

  return t.router({
    auth: t.router({
      status: t.procedure.query(({ ctx }) => ({
        authenticated: ctx.isSessionTokenValid(ctx.sessionToken, ctx.webPassword),
      })),
      login: t.procedure
        .input(z.object({ password: z.string().min(1) }))
        .mutation(({ input, ctx }) => {
          if (!ctx.webPassword) throw new Error("请在 .env 中设置 WEB_PASSWORD");
          const submittedHash = createHash("sha256").update(input.password).digest();
          const configuredHash = createHash("sha256").update(ctx.webPassword).digest();
          if (!timingSafeEqual(submittedHash, configuredHash)) {
            throw new TRPCError({ code: "UNAUTHORIZED", message: "密码不正确，请重试。" });
          }

          if (!ctx.setSessionToken) {
            throw new Error("当前 HTTP 适配器不支持建立登录会话");
          }
          ctx.setSessionToken(ctx.createSessionToken(ctx.webPassword), ctx.sessionDurationSeconds);
          return { authenticated: true };
        }),
      logout: t.procedure.mutation(({ ctx }) => {
        ctx.clearSession?.();
        return { authenticated: false };
      }),
    }),
    chat: t.router({
      history: authenticatedProcedure.query(() => chatService.getHistory()),
      send: authenticatedProcedure
        .input(z.object({ input: z.string().trim().min(1, "请输入消息内容。") }))
        .mutation(({ input }) => chatService.send(input.input)),
      clear: authenticatedProcedure.mutation(async () => {
        await chatService.clearHistory();
        return { cleared: true };
      }),
    }),
  });
}

export const defaultSessionDurationSeconds = sessionDurationSeconds;
export const appRouter = createRouter();
export type AppRouter = typeof appRouter;
