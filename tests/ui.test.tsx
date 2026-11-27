// @vitest-environment jsdom
import React from "react";
import { it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProgressBar } from "@/components/ui";
it("exposes progress to assistive technology", () => {
  render(<ProgressBar value={40} label="Прогресс урока" />);
  expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe(
    "40",
  );
});
