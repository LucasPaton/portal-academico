import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDb } from "@/db/test-utils";
import { enroll, makeClass, makeCourse, makeSubject, makeUser } from "@/db/test-factories";
import type { CurrentUser } from "@/server/session";

const current = vi.hoisted(() => ({ user: null as CurrentUser | null }));
vi.mock("@/server/session", () => ({ getCurrentUser: async () => current.user }));

const { GET } = await import("./route");

beforeEach(resetDb);

const asCurrent = (u: { id: string; name: string; email: string; role: CurrentUser["role"] }) => {
  current.user = { id: u.id, name: u.name, email: u.email, role: u.role, mustChangePassword: false };
};

describe("GET /boletim/pdf", () => {
  it("aluno logado baixa o próprio boletim", async () => {
    const aluno = await makeUser("aluno");
    const c = await makeClass({ subjectId: (await makeSubject((await makeCourse()).id)).id, professorId: (await makeUser("professor")).id });
    await enroll(c.id, aluno.id);
    asCurrent(aluno);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toContain("attachment");
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(new TextDecoder().decode((await res.arrayBuffer()).slice(0, 5))).toBe("%PDF-");
  });

  it("sem sessão, professor ou admin → 404", async () => {
    current.user = null;
    expect((await GET()).status).toBe(404);
    for (const role of ["professor", "admin"] as const) {
      asCurrent(await makeUser(role));
      expect((await GET()).status).toBe(404);
    }
  });

  it("troca de senha pendente → 404", async () => {
    const aluno = await makeUser("aluno");
    current.user = { id: aluno.id, name: aluno.name, email: aluno.email, role: "aluno", mustChangePassword: true };
    expect((await GET()).status).toBe(404);
  });
});
