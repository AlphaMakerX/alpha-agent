import { cookies } from "next/headers";
import { ChatPage } from "@/components/chat-page";
import { isValidSessionToken, sessionCookieName } from "@alpha/server/auth/session";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const password = process.env.WEB_PASSWORD;
  if (!password) throw new Error("请在 .env 中设置 WEB_PASSWORD");

  const session = (await cookies()).get(sessionCookieName)?.value;
  return <ChatPage initialAuthenticated={isValidSessionToken(session, password)} />;
}
