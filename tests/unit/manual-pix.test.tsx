import { fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { describe, expect, it, vi } from "vitest";
import ManualPixDonation from "@/components/donations/ManualPixDonation";
import { siteConfig } from "@/lib/site-config";
import { mockFetch, jsonResponse } from "./helpers";

describe("Doação manual via PIX (gateway desligado)", () => {
  it("o ambiente de teste mantém o gateway desligado", () => {
    expect(siteConfig.donation.pixGatewayEnabled).toBe(false);
  });

  it("exibe a chave institucional e o recebedor, sem formulário, widget ou chamada de rede", () => {
    const fetchMock = mockFetch(() => jsonResponse({}));
    render(<ManualPixDonation />);

    expect(screen.getByText(siteConfig.donation.manualPixKey)).toBeTruthy();
    expect(screen.getByText(siteConfig.donation.accountHolder)).toBeTruthy();
    expect(document.querySelector("form")).toBeNull();
    expect(document.querySelector("input")).toBeNull();
    expect(window.turnstile).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("copia a chave só com dígitos e confirma", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    render(<ManualPixDonation />);
    fireEvent.click(screen.getByRole("button", { name: /Copiar/ }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(siteConfig.donation.manualPixKey.replace(/\D/g, "")));
    expect((await screen.findByRole("status")).textContent).toContain("copiada para a área de transferência");
  });

  it("sem Clipboard API orienta a cópia manual em vez de falhar em silêncio", async () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: vi.fn(async () => Promise.reject(new Error("negado"))) } });
    render(<ManualPixDonation />);
    fireEvent.click(screen.getByRole("button", { name: /Copiar/ }));
    expect(await screen.findByText(/manual|selecione|copie/i)).toBeTruthy();
  });

  it("o link do comprovante aponta para o WhatsApp oficial", () => {
    render(<ManualPixDonation />);
    const link = screen.getAllByRole("link").find((a) => a.getAttribute("href")?.startsWith("https://wa.me/"));
    expect(link?.getAttribute("href")).toContain(siteConfig.contact.whatsapp.number.replace(/\D/g, ""));
  });
});
