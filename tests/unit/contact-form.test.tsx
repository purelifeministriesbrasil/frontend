import { fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { describe, expect, it } from "vitest";
import ContactForm from "@/components/forms/ContactForm";
import { installTurnstileStub, jsonResponse, mockFetch, sentBody } from "./helpers";

const subject = () => document.getElementById("contact-subject") as HTMLSelectElement;

async function renderAt(search: string) {
  window.history.replaceState({}, "", `/contato/${search}`);
  const turnstile = installTurnstileStub();
  render(<ContactForm />);
  await turnstile.ready();
  return turnstile;
}

describe("Contato: ?assunto= (#43)", () => {
  const documented: [string, string][] = [
    ["?assunto=Conferencia", "Conferência"],
    ["?assunto=Editora", "Editora"],
    ["?assunto=Campus", "Visita ao Campus"],
    ["?assunto=Reuni%C3%A3o+Pastoral", "Visita ao Campus"],
    ["?assunto=Dia+de+Imers%C3%A3o", "Visita ao Campus"],
  ];
  for (const [search, expected] of documented) {
    it(`${search} seleciona "${expected}"`, async () => {
      await renderAt(search);
      await waitFor(() => expect(subject().value).toBe(expected));
    });
  }

  it.each(["", "?assunto=", "?assunto=inexistente", "?assunto=%3Cscript%3E", `?assunto=${"x".repeat(300)}`, "?outro=Editora"])(
    "ausente ou desconhecido (%s) mantém Informações Gerais",
    async (search) => {
      await renderAt(search);
      expect(subject().value).toBe("Geral");
    }
  );

  it("o valor da URL nunca vira uma opção nova", async () => {
    await renderAt("?assunto=Qualquer%20Coisa");
    expect(Array.from(subject().options).map((o) => o.value)).toEqual([
      "Geral",
      "Programa Residencial",
      "Online Vida Pura",
      "Conferência",
      "Editora",
      "Visita ao Campus",
      "Viagem EUA",
    ]);
  });
});

describe("Contato: validação e envio", () => {
  async function fill(search = "?assunto=Editora") {
    const turnstile = await renderAt(search);
    fireEvent.input(document.getElementById("contact-fullname")!, { target: { value: "Pessoa de Teste" } });
    fireEvent.input(document.getElementById("contact-email")!, { target: { value: "pessoa@example.com" } });
    fireEvent.input(document.getElementById("contact-message")!, { target: { value: "Mensagem de teste com tamanho suficiente." } });
    fireEvent.click(screen.getByRole("checkbox"));
    return { turnstile, form: document.querySelector("form")! };
  }

  it("envia assunto selecionado pela URL, token e chave de idempotência", async () => {
    const fetchMock = mockFetch(() => jsonResponse({ ok: true, referenceCode: "C-1" }));
    const { turnstile, form } = await fill();
    await turnstile.solve("token-contato-valido");
    fireEvent.submit(form);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentBody(fetchMock.mock.calls[0]!)).toMatchObject({ subject: "Editora", turnstileToken: "token-contato-valido" });
    const headers = (fetchMock.mock.calls[0]![1] as RequestInit).headers as Record<string, string>;
    expect(headers["Idempotency-Key"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(await screen.findByText("Mensagem Enviada")).toBeTruthy();
    expect(turnstile.reset).toHaveBeenCalled();
  });

  it("sem token ou sem consentimento não envia", async () => {
    const fetchMock = mockFetch(() => jsonResponse({ ok: true }));
    const { form } = await fill();
    fireEvent.submit(form);
    expect(await screen.findByText(/Aguarde a verificação de segurança/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("erro 422 do servidor aparece sem perder o formulário", async () => {
    mockFetch(() => jsonResponse({ error: "validation_failed", message: "Alguns campos estão inválidos.", fields: {} }, 422));
    const { turnstile, form } = await fill();
    await turnstile.solve();
    fireEvent.submit(form);
    expect(await screen.findByText(/Alguns campos estão inválidos/)).toBeTruthy();
    expect(document.querySelector("form")).not.toBeNull();
  });
});
