import { eq } from "drizzle-orm";
import { db } from "./index";
import { users } from "./schema";
import { resetDb } from "./truncate";
import { createClass, createCourse, createSubject, enrollStudent } from "@/server/catalog";
import type { CurrentUser } from "@/server/session";
import { createUser } from "@/server/users";

// Apaga TODOS os dados: só roda em modo demo ou com --force.
if (process.env.DEMO_MODE !== "true" && !process.argv.includes("--force")) {
  console.error("Seed recusado: ele apaga todo o banco. Defina DEMO_MODE=true ou passe --force.");
  process.exit(1);
}

const system: CurrentUser = { id: "system", name: "Sistema", email: "", role: "admin", mustChangePassword: false };

const professores = ["Helena Duarte Albuquerque", "Ricardo Menezes Tavares", "Marta Lopes Figueiredo"];
const primeiros = [
  "Ana", "Bruno", "Camila", "Daniel", "Eduarda", "Felipe", "Gabriela", "Henrique", "Isabela", "João",
  "Karina", "Lucas", "Mariana", "Nicolas", "Olívia", "Pedro", "Quésia", "Rafael", "Sofia", "Thiago",
  "Úrsula", "Vinícius", "Wesley", "Yasmin", "Zeca", "Beatriz", "Caio", "Débora", "Eduardo", "Fernanda",
];
const sobrenomes = [
  "Silva", "Souza", "Oliveira", "Santos", "Pereira", "Lima", "Carvalho", "Ribeiro", "Almeida", "Gomes",
  "Martins", "Araújo", "Barbosa", "Rocha", "Cardoso", "Nogueira", "Teixeira", "Moreira", "Castro", "Ferreira",
];

// PRNG determinístico (mulberry32): reexecuções geram os mesmos vínculos.
function prng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = prng(2027);

const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]+/g, ".");

await resetDb();

await createUser(system, { name: "Administrador Demo", email: "admin@demo.portal", role: "admin" });
const profs = [];
for (const [i, name] of professores.entries()) {
  profs.push((await createUser(system, { name, email: i === 0 ? "professor@demo.portal" : `${slug(name)}@demo.portal`, role: "professor" })).user);
}
const alunos = [];
for (let i = 0; i < 30; i++) {
  const name = `${primeiros[i]} ${sobrenomes[i % 20]} ${sobrenomes[(i * 7 + 3) % 20]}`;
  alunos.push((await createUser(system, { name, email: i === 0 ? "aluno@demo.portal" : `${slug(name)}@demo.portal`, role: "aluno" })).user);
}
// Contas de demo entram sem senha e sem troca obrigatória; as senhas aleatórias nunca são exibidas.
await db.update(users).set({ mustChangePassword: false }).where(eq(users.role, "admin"));
for (const u of [...profs, ...alunos]) await db.update(users).set({ mustChangePassword: false }).where(eq(users.id, u.id));

const cc = await createCourse(system, { name: "Ciência da Computação" });
const ti = await createCourse(system, { name: "Técnico em Informática" });
const disciplinas = [
  [cc, "Algoritmos e Estruturas de Dados", 80],
  [cc, "Banco de Dados", 60],
  [cc, "Engenharia de Software", 60],
  [ti, "Lógica de Programação", 60],
  [ti, "Redes de Computadores", 40],
  [ti, "Desenvolvimento Web", 80],
] as const;
const turmas = [];
for (const [i, [curso, nome, horas]] of disciplinas.entries()) {
  const s = await createSubject(system, { courseId: curso.id, name: nome, workloadHours: horas });
  turmas.push(await createClass(system, { subjectId: s.id, professorId: profs[i % 3].id, term: "2027.1", name: "Turma A" }));
}

let matriculas = 0;
for (const a of alunos) {
  const n = 2 + Math.floor(rand() * 3); // 2–4 turmas
  const pool = [...turmas];
  for (let k = 0; k < n; k++) {
    const [t] = pool.splice(Math.floor(rand() * pool.length), 1);
    await enrollStudent(system, t.id, a.id);
    matriculas++;
  }
}

console.log(`seed concluído: 1 admin, ${profs.length} professores, ${alunos.length} alunos, 2 cursos, ${disciplinas.length} disciplinas, ${turmas.length} turmas, ${matriculas} matrículas`);
process.exit(0);
