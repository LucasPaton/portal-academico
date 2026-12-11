import { describe, expect, it } from "vitest";
import { checkLimit, clearLimit, recordFailure } from "./rate-limit";

describe("rate-limit", () => {
  it("bloqueia após 5 falhas, libera após 15 min e ao limpar", () => {
    const t = 1_000_000;
    for (let i = 0; i < 5; i++) {
      expect(checkLimit("k", t)).toBe(true);
      recordFailure("k", t);
    }
    expect(checkLimit("k", t)).toBe(false);
    expect(checkLimit("outro", t)).toBe(true);
    expect(checkLimit("k", t + 15 * 60_000)).toBe(true);
    recordFailure("k", t + 1);
    clearLimit("k");
    expect(checkLimit("k", t)).toBe(true);
  });
});
