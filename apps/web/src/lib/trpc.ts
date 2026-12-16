"use client";

import { routerType } from "@trpc/client";
import { createTRPCContext } from "@trpc/tanstack-react-query";
import type { AppRouter } from "@alpha/server/trpc/router";

export const { TRPCProvider, useTRPC } = createTRPCContext({
  router: routerType<AppRouter>(),
});
