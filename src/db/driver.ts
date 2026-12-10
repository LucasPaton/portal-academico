export type Driver =
  | { kind: "postgres"; url: string }
  | { kind: "pglite"; dir: string | undefined };

/** Escolhe o driver pela URL. Valor desconhecido ou ausente em produção é erro, nunca fallback silencioso. */
export function resolveDriver(url: string | undefined, nodeEnv?: string): Driver {
  if (url === undefined) {
    if (nodeEnv === "production") throw new Error("DATABASE_URL é obrigatória em produção");
    return { kind: "pglite", dir: undefined };
  }
  if (/^postgres(ql)?:\/\//.test(url)) return { kind: "postgres", url };
  if (url.startsWith("pglite:")) {
    const dir = url.slice("pglite:".length);
    return { kind: "pglite", dir: dir === "memory" ? undefined : dir };
  }
  throw new Error("DATABASE_URL inválida: use postgres://, postgresql:// ou pglite:<memory|dir>");
}
