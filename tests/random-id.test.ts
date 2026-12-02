import { afterEach, expect, it, vi } from "vitest";
import { randomId } from "@/lib/random-id";

afterEach(() => vi.unstubAllGlobals());

it("creates valid distinct v4 UUIDs without the secure-context randomUUID API", () => {
  const getRandomValues = globalThis.crypto.getRandomValues.bind(
    globalThis.crypto,
  );
  vi.stubGlobal("crypto", { getRandomValues });
  const ids = Array.from({ length: 100 }, () => randomId());
  expect(new Set(ids).size).toBe(100);
  for (const id of ids)
    expect(id).toMatch(
      /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
    );
});

it("uses native randomUUID when available", () => {
  const native = vi.fn(() => "native-id");
  vi.stubGlobal("crypto", { randomUUID: native });
  expect(randomId()).toBe("native-id");
  expect(native).toHaveBeenCalledOnce();
});
