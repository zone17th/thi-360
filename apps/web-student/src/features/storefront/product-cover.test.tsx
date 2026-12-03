import { fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import enMessages from "@/messages/en.json";
import { renderWithProviders } from "@/test/render";
import { FULL_CARD } from "@/test/storefront-fixtures";
import { ProductCover } from "./product-cover";

function cover(code: string, format: string, coverUrl?: string | null) {
  return <ProductCover product={{ ...FULL_CARD, examKind: { ...FULL_CARD.examKind, code }, format, coverUrl }} />;
}

describe("ProductCover", () => {
  it.each([
    ["HSA", "FULL", "HSA"], [" qda ", "FULL", "QDA"], ["THPTQG", "FULL", "THPTQG"],
    ["hsa", " part ", "HSA/PART"], ["BCA", "FULL", "BCA"], ["VACT", "FULL", "VACT"],
    ["SPT", "SUBJECT", "SPT"], ["SP2E", "FULL", "SP2E"], ["HSCA", "FULL", "HSCA"], ["VSAT", "PART", "VSAT"],
    ["TSA", "FULL", "TSA"],
  ])("%s/%s uses the approved print %s when there is no upload", (kind, format, preset) => {
    const { container } = renderWithProviders(cover(kind, format, null));
    const print = container.querySelector("svg")!;
    expect(print).toHaveAttribute("data-cover-preset", preset);
    expect(print.querySelector("text")).toHaveTextContent(kind.trim().toUpperCase());
    expect(print.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });

  it("an unrecognised exam and a bundle use distinct localized covers", () => {
    const { container, rerender } = renderWithProviders(cover("UNLISTED", "FULL", "   "), {
      locale: "en", messages: enMessages,
    });
    expect(container.querySelector('[data-cover-preset="DEFAULT"] text')).toHaveTextContent("Exam");
    rerender(cover("UNLISTED", "BUNDLE"));
    expect(container.querySelector('[data-cover-preset="BUNDLE"] text')).toHaveTextContent("Exam bundle");
  });

  it("prefers a trimmed upload URL and tries a replacement after the previous image fails", () => {
    const { container, rerender } = renderWithProviders(cover("HSA", "PART", "  /covers/first  "));
    const image = container.querySelector("img")!;
    expect(image).toHaveAttribute("src", "/covers/first");
    expect(image).toHaveAttribute("alt", "");
    expect(image).toHaveAttribute("loading", "lazy");
    expect(container.querySelector("svg")).toBeNull();

    fireEvent.error(image);
    expect(container.querySelector('[data-cover-preset="HSA/PART"]')).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
    rerender(cover("HSA", "PART", "/covers/replacement"));
    expect(container.querySelector("img")).toHaveAttribute("src", "/covers/replacement");
    expect(container.querySelector("svg")).toBeNull();
  });

  it("falls back to the printed cover immediately when the image already failed before hydration", () => {
    const complete = vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    const naturalWidth = vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(0);
    try {
      const { container } = renderWithProviders(cover("HSA", "PART", "/covers/broken-before-hydrate"));
      expect(container.querySelector("img")).toBeNull();
      expect(container.querySelector('[data-cover-preset="HSA/PART"]')).toBeInTheDocument();
    } finally {
      complete.mockRestore();
      naturalWidth.mockRestore();
    }
  });
});
