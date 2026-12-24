import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import Onboarding from "../pages/Onboarding";

const setup = (businessName?: string) =>
  render(
    <Onboarding businessName={businessName} onGenerateFaqs={vi.fn()} onComplete={vi.fn()} />,
  );

describe("Onboarding business name", () => {
  it("is not asked again when it was given at sign-up", () => {
    setup("Polar Point");
    expect(screen.queryByLabelText("Business name")).toBeNull();
    expect(screen.getByLabelText("Industry")).toBeTruthy();
  });

  it("is still asked when the workspace has none", () => {
    setup("  ");
    const field = screen.getByLabelText("Business name") as HTMLInputElement;
    fireEvent.change(field, { target: { value: "Luma" } });
    expect(field.value).toBe("Luma");
  });
});
