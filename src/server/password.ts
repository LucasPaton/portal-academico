import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { auth } from "@/lib/auth";

/** Troca a senha do usuário da sessão (exige a atual), limpa mustChangePassword e revoga as outras sessões. */
export async function changeOwnPassword(headers: Headers, currentPassword: string, newPassword: string) {
  const res = await auth.api.changePassword({
    headers,
    body: { currentPassword, newPassword, revokeOtherSessions: true },
  });
  await db.update(users).set({ mustChangePassword: false }).where(eq(users.id, res.user.id));
}
