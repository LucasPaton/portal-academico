/** Erro esperado de regra de negócio/validação: a mensagem (pt-BR) pode ser mostrada ao usuário. */
export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DomainError";
  }
}

/** Postgres 23505 (unique_violation) — postgres.js expõe `code` no erro; Drizzle/PGlite no `cause`. */
export function isUniqueViolation(e: unknown): boolean {
  const code = (x: unknown) => (x as { code?: string } | null)?.code;
  return code(e) === "23505" || code((e as { cause?: unknown } | null)?.cause) === "23505";
}
