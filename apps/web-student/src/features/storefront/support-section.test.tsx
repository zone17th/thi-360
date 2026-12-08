import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SITE_CONTACT } from "@/lib/contact";
import enMessages from "@/messages/en.json";
import viMessages from "@/messages/vi.json";
import { renderWithProviders } from "@/test/render";
import { SupportSection } from "./landing-sections";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("SupportSection (UNI-1781)", () => {
  it("có NEXT_PUBLIC_SUPPORT_*: hiện thẻ hỗ trợ, điện thoại, email, giờ hỗ trợ và nút liên hệ ưu tiên email", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_PHONE", "0900 000 000");
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_EMAIL", "ho-tro@example.test");
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_HOURS", "8:00 - 17:00, thứ Hai đến thứ Sáu");
    renderWithProviders(<SupportSection />);

    const section = screen.getByRole("region", { name: viMessages.landing.support.title });
    expect(section).toHaveTextContent(viMessages.landing.support.description);
    expect(within(section).getByText("Điện thoại").nextElementSibling).toHaveTextContent("0900 000 000");
    expect(within(section).getByText("Email").nextElementSibling).toHaveTextContent("ho-tro@example.test");
    expect(within(section).getByText("Giờ hỗ trợ").nextElementSibling).toHaveTextContent("thứ Hai đến thứ Sáu");
    expect(within(section).getByRole("link", { name: "0900 000 000" })).toHaveAttribute("href", "tel:0900 000 000");
    expect(within(section).getByRole("link", { name: "ho-tro@example.test" })).toHaveAttribute("href", "mailto:ho-tro@example.test");
    expect(within(section).getByRole("link", { name: "Liên hệ hỗ trợ" })).toHaveAttribute(
      "href",
      "mailto:ho-tro@example.test",
    );
    expect(section).not.toHaveTextContent("đang được cập nhật");
  });

  it("chỉ cấu hình điện thoại: chỉ hiện kênh điện thoại và nút liên hệ trỏ tel:", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_PHONE", "0900 000 000");
    renderWithProviders(<SupportSection />);

    const section = screen.getByRole("region", { name: viMessages.landing.support.title });
    expect(within(section).getByText("Điện thoại")).toBeInTheDocument();
    expect(within(section).queryByText("Email")).toBeNull();
    expect(within(section).queryByText("Giờ hỗ trợ")).toBeNull();
    expect(within(section).getByRole("link", { name: "Liên hệ hỗ trợ" })).toHaveAttribute("href", "tel:0900 000 000");
  });

  it("biến môi trường trống: vẫn hiện thẻ theo mockup và nút dẫn tới email liên hệ mặc định SITE_CONTACT", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_PHONE", "");
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_EMAIL", "  ");
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_HOURS", "");
    renderWithProviders(<SupportSection />);

    const section = screen.getByRole("region", { name: viMessages.landing.support.title });
    expect(section).toHaveTextContent(viMessages.landing.support.description);
    expect(section).not.toHaveTextContent("đang được cập nhật");
    expect(within(section).queryByRole("term")).toBeNull();
    expect(within(section).getByRole("link", { name: "Liên hệ hỗ trợ" })).toHaveAttribute(
      "href",
      `mailto:${SITE_CONTACT.email}`,
    );
    const icons = section.querySelectorAll("svg");
    expect(icons.length).toBeGreaterThanOrEqual(2);
    for (const icon of icons) expect(icon).toHaveAttribute("aria-hidden", "true");
  });

  it("shows configured hours and falls back CTA link to SITE_CONTACT email when env email/phone are empty", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_PHONE", "");
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_EMAIL", " ");
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_HOURS", "Mon–Fri, 09:00–17:00");
    renderWithProviders(<SupportSection />, { locale: "en", messages: enMessages });

    const section = within(screen.getByRole("region", { name: enMessages.landing.support.title }));
    expect(section.getByRole("definition")).toHaveTextContent("Mon–Fri, 09:00–17:00");
    expect(section.getByRole("link", { name: enMessages.landing.support.contact })).toHaveAttribute(
      "href",
      `mailto:${SITE_CONTACT.email}`,
    );
  });

  it("tiếng Anh: tiêu đề, mô tả và nhãn nút bằng tiếng Anh", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_EMAIL", "ho-tro@example.test");
    renderWithProviders(<SupportSection />, { locale: "en", messages: enMessages });

    const section = screen.getByRole("region", { name: enMessages.landing.support.title });
    expect(section).toHaveTextContent(enMessages.landing.support.description);
    expect(within(section).getByText("Email")).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: "Contact support" })).toHaveAttribute(
      "href",
      "mailto:ho-tro@example.test",
    );
  });
});
