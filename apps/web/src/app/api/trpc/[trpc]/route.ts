import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { cookies, headers } from "next/headers";
import { createSessionToken, isValidSessionToken, sessionCookieName } from "@alpha/server/auth/session";
import { createRouter } from "@alpha/server/trpc/router";

const router = createRouter();
const sessionDuration = 8 * 60 * 60;

/** Next.js App Router 中的 tRPC HTTP 入口。 */
const handler = async (request: Request) => {
  const cookieStore = await cookies();
  const requestHeaders = await headers();
  const password = process.env.WEB_PASSWORD ?? "";

  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req: request,
    router,
    createContext: ({ resHeaders }) => ({
      sessionToken: cookieStore.get(sessionCookieName)?.value,
      webPassword: password,
      sessionDurationSeconds: sessionDuration,
      isSessionTokenValid: isValidSessionToken,
      createSessionToken,
      setSessionToken: (token: string, maxAge: number) => {
        resHeaders.set(
          "Set-Cookie",
          `${sessionCookieName}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${requestHeaders.get("x-forwarded-proto") === "https" ? "; Secure" : ""}`,
        );
      },
      clearSession: () => {
        resHeaders.set("Set-Cookie", `${sessionCookieName}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
      },
    }),
  });
};

export { handler as GET, handler as POST };
