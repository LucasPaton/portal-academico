import { cn } from "./utils";
test("cn junta classes e resolve conflito do tailwind", () => {
  expect(cn("p-2", "p-4")).toBe("p-4");
});
