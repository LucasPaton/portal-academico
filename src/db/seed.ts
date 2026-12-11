import { eq } from "drizzle-orm";
import { db } from "./index";
import { assessments, attendance, grades, lessons, quizQuestions, quizSubmissions, quizzes, users } from "./schema";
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

const matriculados: { classId: string; studentId: string; first: boolean }[] = [];
let matriculas = 0;
for (const a of alunos) {
  const n = 2 + Math.floor(rand() * 3); // 2–4 turmas
  const pool = [...turmas];
  for (let k = 0; k < n; k++) {
    const [t] = pool.splice(Math.floor(rand() * pool.length), 1);
    await enrollStudent(system, t.id, a.id);
    matriculados.push({ classId: t.id, studentId: a.id, first: a === alunos[0] });
    matriculas++;
  }
}

// Aulas, chamada e notas (determinístico): 12 aulas semanais a partir de 2027-02-01,
// avaliações de peso 2/3/5 e um perfil de situação por matrícula.
const day = (base: string, plus: number) => new Date(Date.parse(`${base}T00:00:00Z`) + plus * 86400000).toISOString().slice(0, 10);
const topics = ["Apresentação da disciplina", "Conceitos básicos", "Exercícios práticos", "Estudo de caso", "Revisão", "Tópicos avançados"];
type Perfil = { notas: number[]; rec?: number; faltas?: number };
const perfis: Record<string, Perfil> = {
  aprovado: { notas: [8, 8.5, 9] },
  aprovadoB: { notas: [7, 7.5, 8] },
  recuperacao: { notas: [5, 6, 5.5] },
  aprovadoPosRec: { notas: [5, 6, 5.5], rec: 7 },
  reprovadoNota: { notas: [3, 4, 3.5], rec: 4 },
  reprovadoFalta: { notas: [8, 9, 8.5], faltas: 5 },
};
const ciclo = ["aprovado", "aprovadoB", "recuperacao", "aprovadoPosRec", "aprovado", "reprovadoNota", "aprovadoB", "reprovadoFalta"];
const pesos = ["2.00", "3.00", "5.00"];
const porTurma = new Map<string, { lessonIds: string[]; assessIds: string[]; recId: string }>();
for (const t of turmas) {
  const ls = await db.insert(lessons).values(Array.from({ length: 12 }, (_, i) => ({ classId: t.id, date: day("2027-02-01", i * 7), topic: `${topics[i % topics.length]} ${i + 1}` }))).returning({ id: lessons.id });
  const regs = await db.insert(assessments).values(pesos.map((weight, i) => ({ classId: t.id, name: `Prova ${i + 1}`, weight, date: day("2027-03-01", i * 28) }))).returning({ id: assessments.id });
  const [rec] = await db.insert(assessments).values({ classId: t.id, name: "Recuperação", kind: "recuperacao", weight: "1.00", date: "2027-05-06" }).returning({ id: assessments.id });
  porTurma.set(t.id, { lessonIds: ls.map((l) => l.id), assessIds: regs.map((r) => r.id), recId: rec.id });
}
let n = 0;
let firstSeen = 0;
for (const m of matriculados) {
  // aluno@demo.portal: 1ª turma aprovada, 2ª em recuperação (vitrine do boletim)
  const nome = m.first && firstSeen < 2 ? ["aprovado", "recuperacao"][firstSeen++] : ciclo[n++ % ciclo.length];
  const perfil = perfis[nome];
  const faltas = perfil.faltas ?? Math.floor(rand() * 3);
  const c = porTurma.get(m.classId)!;
  await db.insert(attendance).values(c.lessonIds.map((lessonId, i) => ({ lessonId, studentId: m.studentId, status: i < faltas ? ("falta" as const) : ("presente" as const) })));
  const notas = perfil.notas.map((v, i) => ({ assessmentId: c.assessIds[i], studentId: m.studentId, value: v.toFixed(2) }));
  if (perfil.rec !== undefined) notas.push({ assessmentId: c.recId, studentId: m.studentId, value: perfil.rec.toFixed(2) });
  await db.insert(grades).values(notas);
}

// Questionários: um encerrado (com respostas) e um aberto por turma; prazos relativos à data do seed.
const perguntas = [
  { prompt: "Qual estrutura segue a ordem FIFO?", options: ["Pilha", "Fila", "Árvore", "Grafo"], correctIndex: 1 },
  { prompt: "Qual comando SQL lê dados de uma tabela?", options: ["INSERT", "UPDATE", "SELECT"], correctIndex: 2 },
  { prompt: "Qual é a complexidade da busca binária?", options: ["O(n)", "O(log n)", "O(n²)", "O(1)"], correctIndex: 1 },
  { prompt: "HTTP 404 significa:", options: ["Erro no servidor", "Não encontrado", "Sem permissão"], correctIndex: 1 },
];
const agora = Date.now();
let envios = 0;
for (const t of turmas) {
  const [fechado] = await db.insert(quizzes).values({ classId: t.id, title: "Questionário diagnóstico", dueAt: new Date(agora - 7 * 86400000) }).returning({ id: quizzes.id });
  const [aberto] = await db.insert(quizzes).values({ classId: t.id, title: "Questionário de revisão", dueAt: new Date(agora + 30 * 86400000) }).returning({ id: quizzes.id });
  for (const quizId of [fechado.id, aberto.id]) await db.insert(quizQuestions).values(perguntas.map((q, position) => ({ quizId, position, ...q })));
  for (const m of matriculados.filter((x) => x.classId === t.id)) {
    // ~70% de acerto por questão
    const answers = perguntas.map((q) => (rand() < 0.7 ? q.correctIndex : (q.correctIndex + 1) % q.options.length));
    const score = answers.filter((a, i) => a === perguntas[i].correctIndex).length;
    await db.insert(quizSubmissions).values({ quizId: fechado.id, studentId: m.studentId, answers, score });
    envios++;
  }
}

console.log(`seed concluído: 1 admin, ${profs.length} professores, ${alunos.length} alunos, 2 cursos, ${disciplinas.length} disciplinas, ${turmas.length} turmas, ${matriculas} matrículas, ${turmas.length * 2} questionários, ${envios} respostas`);
process.exit(0);
