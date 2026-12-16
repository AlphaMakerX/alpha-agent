"use client";

import { FormEvent, useState } from "react";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { useTRPC } from "@/lib/trpc";

/** 固定密码登录页面。 */
export function LoginPage() {
  const [password, setPassword] = useState("");
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const login = useMutation(trpc.auth.login.mutationOptions({
    onSuccess: async () => {
      await queryClient.invalidateQueries();
    },
  }));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    login.mutate({ password });
  }

  return (
    <main className="grid min-h-screen place-items-center p-6">
      <section className="w-full max-w-[400px] rounded-[22px] border border-white/70 bg-white/90 p-9 shadow-[0_20px_65px_rgba(49,63,120,.09)] max-sm:p-6">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-[14px] bg-gradient-to-br from-indigo-400 to-indigo-600 text-xl font-bold text-white shadow-lg shadow-indigo-200">α</div>
          <div>
            <div className="text-[15px] font-bold">Alpha Agent</div>
            <div className="mt-1 text-[11px] text-slate-500">个人 AI 工作台</div>
          </div>
        </div>

        <h1 className="mt-9 text-[23px] font-semibold tracking-tight">欢迎回来</h1>
        <p className="mt-2 text-[13px] leading-6 text-slate-500">输入访问密码，继续你的智能对话。</p>

        <form className="mt-7" onSubmit={submit}>
          <label className="mb-2 block text-xs font-semibold text-slate-600" htmlFor="password">访问密码</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            autoFocus
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100"
          />
          <button
            type="submit"
            disabled={login.isPending || password.length === 0}
            className="mt-4 h-11 w-full rounded-xl bg-indigo-600 text-sm font-semibold text-white shadow-md shadow-indigo-200 transition hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-60"
          >
            {login.isPending ? "正在登录…" : "登录"}
          </button>
          <div className="mt-3 min-h-5 text-xs text-rose-600" role="alert">
            {login.error?.message}
          </div>
        </form>
        <div className="mt-4 text-center text-[10px] text-slate-400">登录状态将在 8 小时后过期</div>
      </section>
    </main>
  );
}
