import { describe, expect, it } from "vitest";
import { todayISO } from "../../src/lib/crypto.js";

describe("todayISO", () => {
  it("usa o dia de Maputo, não o de UTC", () => {
    expect(todayISO(new Date("2026-12-31T21:59:00Z"))).toBe("2026-12-31");
    expect(todayISO(new Date("2026-12-31T22:00:00Z"))).toBe("2027-01-01");
  });
});
