"use client";

import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LoginPage } from "@/components/login-page";
import { useTRPC } from "@/lib/trpc";

/** 提供单线程连续对话的网页入口。 */
export function ChatPage({ initialAuthenticated }: { initialAuthenticated: boolean }) {
  const [input, setInput] = useState("");
  const conversationRef = useRef<HTMLDivElement>(null);
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const authStatus = useQuery(trpc.auth.status.queryOptions(undefined, {
    initialData: { authenticated: initialAuthenticated },
    retry: false,
  }));
  const historyQuery = trpc.chat.history.queryOptions();
  const history = useQuery({
    ...historyQuery,
    enabled: initialAuthenticated || authStatus.data?.authenticated === true,
  });
  const send = useMutation(trpc.chat.send.mutationOptions({
    onMutate: async ({ input: message }) => {
      setInput("");
      await queryClient.cancelQueries({ queryKey: historyQuery.queryKey });
      const previous = queryClient.getQueryData(historyQuery.queryKey);
      queryClient.setQueryData(historyQuery.queryKey, (messages) => [
        ...(messages ?? []),
        { role: "user" as const, content: message },
      ]);
      return { previous };
    },
    onError: (_error, variables, context) => {
      queryClient.setQueryData(historyQuery.queryKey, context?.previous);
      setInput(variables.input);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: historyQuery.queryKey });
    },
  }));
  const clear = useMutation(trpc.chat.clear.mutationOptions({
    onSuccess: () => queryClient.setQueryData(historyQuery.queryKey, []),
  }));
  const logout = useMutation(trpc.auth.logout.mutationOptions({
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: trpc.auth.status.queryKey() });
    },
  }));

  useEffect(() => {
    const conversation = conversationRef.current;
    if (conversation) conversation.scrollTop = conversation.scrollHeight;
  }, [history.data, send.isPending]);

  if (!authStatus.data.authenticated) return <LoginPage />;

  const messages = history.data ?? [];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = input.trim();
    if (!message || send.isPending) return;
    send.mutate({ input: message });
  }

  function onInputKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  const suggestions = [
    "帮我把一段话改得更清晰",
    "用简单的话解释一个复杂概念",
    "帮我梳理一下今天的优先事项",
    "给我一些周末放松的灵感",
  ];

  return (
    <main className="mx-auto grid min-h-screen max-w-[1600px] grid-cols-[248px_minmax(0,1fr)] max-md:grid-cols-1">
      <aside className="flex flex-col border-r border-slate-200/80 bg-white/70 p-[25px_18px_19px] max-md:hidden">
        <div className="flex items-center gap-3 px-2 pb-7">
          <div className="grid size-[38px] place-items-center rounded-[13px] bg-gradient-to-br from-indigo-400 to-indigo-600 text-lg font-bold text-white shadow-md shadow-indigo-200">α</div>
          <div>
            <div className="text-[15px] font-bold">Alpha Agent</div>
            <div className="mt-1 text-[11px] text-slate-500">个人 AI 工作台</div>
          </div>
        </div>
        <div className="px-2 text-[10px] font-bold uppercase tracking-[1px] text-slate-400">工作空间</div>
        <div className="mt-3 flex items-center gap-3 rounded-xl bg-indigo-50 px-3 py-2.5 text-[13px] font-semibold text-slate-700">
          <span className="grid size-6 place-items-center rounded-lg bg-white text-indigo-600">✳</span>智能对话
        </div>
        <div className="mt-6 rounded-[13px] border border-slate-100 bg-white/80 p-4">
          <div className="text-xs font-semibold">轻量 Agent Core</div>
          <div className="mt-2 text-[11px] leading-relaxed text-slate-500">对话通过 Service 与 Repository 保存到 PostgreSQL。</div>
        </div>
        <div className="mt-auto px-2 pt-4 text-[11px] leading-relaxed text-slate-500">你的 API Key 保存在服务端。此入口使用固定密码保护。</div>
      </aside>

      <section className="flex min-w-0 flex-col">
        <header className="flex h-[68px] shrink-0 items-center justify-between border-b border-slate-200/70 px-9 max-md:h-[58px] max-md:px-4">
          <div className="text-xs text-slate-400">Alpha Agent <span className="px-1">/</span> <strong className="font-semibold text-slate-700">智能对话</strong></div>
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-2 rounded-full border border-slate-200 bg-white/80 px-2.5 py-1.5 text-[11px] text-slate-500">
              <i className="size-1.5 rounded-full bg-emerald-500" />已登录
            </span>
            <button onClick={() => clear.mutate()} disabled={clear.isPending || send.isPending || messages.length === 0} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-500 hover:text-slate-800 disabled:opacity-50">清空对话</button>
            <button onClick={() => logout.mutate()} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-500 hover:text-slate-800">退出登录</button>
          </div>
        </header>

        <div ref={conversationRef} className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-8 py-9 max-md:px-4 max-md:py-6">
          {history.isPending ? (
            <div className="grid flex-1 place-items-center text-sm text-slate-400">正在读取对话…</div>
          ) : messages.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center pb-12 text-center">
              <div className="mb-6 grid size-16 place-items-center rounded-[22px] border border-indigo-100 bg-gradient-to-br from-white to-indigo-50 text-3xl text-indigo-600 shadow-xl shadow-indigo-950/5">✳</div>
              <h1 className="text-[clamp(25px,3vw,32px)] font-semibold tracking-tight">你好，我是 Alpha Agent</h1>
              <p className="mt-3 max-w-[440px] text-sm leading-relaxed text-slate-500">告诉我你正在想什么，或者从一个小问题开始。我们可以在这段对话里继续聊下去。</p>
              <div className="mt-8 grid w-full max-w-[610px] grid-cols-2 gap-2.5 max-sm:grid-cols-1">
                {suggestions.map((suggestion) => (
                  <button key={suggestion} onClick={() => setInput(suggestion)} className="rounded-[13px] border border-slate-200 bg-white/80 p-3.5 text-left text-xs leading-relaxed text-slate-600 transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md">{suggestion}</button>
                ))}
              </div>
            </div>
          ) : messages.map((message, index) => (
            <div key={`${index}-${message.role}`} className={`flex items-start gap-3 ${message.role === "user" ? "justify-end" : ""}`}>
              {message.role === "assistant" && <div className="grid size-[29px] shrink-0 place-items-center rounded-[10px] border border-indigo-100 bg-white text-sm font-bold text-indigo-600">α</div>}
              <div className={`max-w-[min(76%,680px)] whitespace-pre-wrap break-words rounded-[15px] px-4 py-3 text-[13px] leading-7 ${message.role === "user" ? "rounded-tr-sm bg-indigo-600 text-white shadow-md shadow-indigo-950/10" : "rounded-tl-sm border border-slate-200 bg-white text-slate-700"}`}>
                {message.content}
              </div>
            </div>
          ))}
          {send.isPending && (
            <div className="flex items-start gap-3">
              <div className="grid size-[29px] shrink-0 place-items-center rounded-[10px] border border-indigo-100 bg-white text-sm font-bold text-indigo-600">α</div>
              <div className="flex h-11 items-center gap-1.5 rounded-[15px] rounded-tl-sm border border-slate-200 bg-white px-4">
                <span className="size-1.5 animate-bounce rounded-full bg-slate-400" />
                <span className="size-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:120ms]" />
                <span className="size-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:240ms]" />
              </div>
            </div>
          )}
          {send.error && <div className="rounded-xl border border-rose-100 bg-rose-50 p-3 text-xs leading-relaxed text-rose-700">{send.error.message}</div>}
        </div>

        <div className="shrink-0 px-8 pb-5 max-md:px-4 max-md:pb-[max(13px,env(safe-area-inset-bottom))]">
          <form onSubmit={submit} className="flex items-end gap-3 rounded-[17px] border border-slate-200 bg-white/95 p-3 pl-4 shadow-[0_9px_32px_rgba(46,58,92,.065)] focus-within:border-indigo-200">
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={onInputKeyDown}
              disabled={send.isPending}
              rows={1}
              placeholder="发消息给 Alpha Agent…"
              aria-label="输入消息"
              className="max-h-40 min-h-[29px] w-full resize-none border-0 bg-transparent text-[13px] leading-relaxed text-slate-800 outline-none placeholder:text-slate-400"
            />
            <button type="submit" disabled={send.isPending || !input.trim()} aria-label="发送消息" className="grid size-[37px] shrink-0 place-items-center rounded-xl bg-indigo-600 text-white shadow-md shadow-indigo-200 transition hover:bg-indigo-700 disabled:opacity-45">
              <svg viewBox="0 0 24 24" fill="none" className="size-[17px]" aria-hidden="true"><path d="M12 19V5m0 0 6 6m-6-6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          </form>
          <div className="pt-2 text-center text-[10px] text-slate-400">Enter 发送 <span className="px-1">·</span> Shift + Enter 换行</div>
        </div>
      </section>
    </main>
  );
}
