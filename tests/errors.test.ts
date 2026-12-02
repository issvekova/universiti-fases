import { expect, it } from "vitest";
import {
  apiError,
  errorMessage,
  PublicError,
  TECHNICAL_ERROR,
} from "@/lib/errors";

it("does not expose runtime, network, JSON or arbitrary API error details", () => {
  for (const error of [
    new TypeError("crypto.randomUUID is not a function"),
    new SyntaxError("Unexpected token <"),
    new Error("password=secret; C:/private/server.js"),
    "internal details",
    null,
    apiError({ error: "database secrets" }, 400),
    apiError({ error: "database secrets", userFacing: true }, 500),
  ]) {
    expect(errorMessage(error)).toBe(TECHNICAL_ERROR);
  }
});
it("preserves explicit user guidance from local code and expected API failures", () => {
  expect(errorMessage(new PublicError("Выберите раздел"))).toBe(
    "Выберите раздел",
  );
  expect(
    errorMessage(
      apiError({ error: "Неверный логин или пароль", userFacing: true }, 401),
    ),
  ).toBe("Неверный логин или пароль");
});
