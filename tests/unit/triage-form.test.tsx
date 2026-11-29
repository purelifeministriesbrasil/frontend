import { fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { describe, expect, it } from "vitest";
import TriageForm from "@/components/forms/TriageForm";
import { installTurnstileStub, jsonResponse, mockFetch, sentBody } from "./helpers";

type Channel = "whatsapp" | "telefone" | "email";

/** Percorre o gate de maioridade e preenche o mínimo exigido; dados fictícios (sem PII real). */
async function fillTriage(channel: Channel, phone?: string) {
  const turnstile = installTurnstileStub();
  render(<TriageForm />);
  fireEvent.click(screen.getByRole("button", { name: /Sim, tenho 18 anos/ }));
  await turnstile.ready();

  fireEvent.input(document.getElementById("triage-fullname")!, { target: { value: "Pessoa de Teste" } });
  fireEvent.input(document.getElementById("triage-email")!, { target: { value: "pessoa@example.com" } });
  fireEvent.change(document.getElementById("triage-channel")!, { target: { value: channel } });
  if (phone !== undefined) fireEvent.input(document.getElementById("triage-phone")!, { target: { value: phone } });
  fireEvent.click(screen.getByRole("checkbox"));
  await turnstile.solve();
  return { turnstile, form: document.querySelector("form")! };
}

const phoneError = () => document.getElementById("triage-error-phone");

describe("Triagem: matriz canal × telefone (#44)", () => {
  const cases: { channel: Channel; phone?: string; accepted: boolean }[] = [
    { channel: "whatsapp", accepted: false },
    { channel: "telefone", accepted: false },
    { channel: "email", accepted: true },
    { channel: "whatsapp", phone: "(61) 99999-8888", accepted: true },
    { channel: "telefone", phone: "61999998888", accepted: true },
    { channel: "email", phone: "(61) 99999-8888", accepted: true },
  ];

  for (const { channel, phone, accepted } of cases) {
    it(`${channel} ${phone ? "com telefone" : "sem telefone"} → ${accepted ? "enviado" : "recusado"}`, async () => {
      const fetchMock = mockFetch(() => jsonResponse({ ok: true, referenceCode: "PLM-TEST-0001" }));
      const { form } = await fillTriage(channel, phone);
      fireEvent.submit(form);

      if (accepted) {
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
        const body = sentBody(fetchMock.mock.calls[0]!);
        expect(body.contactChannel).toBe(channel);
        expect(body.turnstileToken).toBe("token-de-teste-valido");
        expect("phone" in body).toBe(Boolean(phone));
        expect(await screen.findByText("PLM-TEST-0001")).toBeTruthy();
      } else {
        expect(await screen.findByText(/Informe um telefone para ser contatado/)).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
      }
    });
  }

  it("a mensagem explica por que o número é necessário e como evitá-lo", async () => {
    await fillTriage("whatsapp");
    const hint = document.getElementById("triage-hint-phone")!.textContent!;
    expect(hint).toMatch(/Necessário/);
    expect(hint).toMatch(/Escolha E-mail/);
  });

  it("o campo é obrigatório para WhatsApp/ligação e opcional para e-mail (aria-required e rótulo)", async () => {
    await fillTriage("whatsapp");
    const phone = document.getElementById("triage-phone")!;
    expect(phone.getAttribute("aria-required")).toBe("true");
    expect(screen.getByText("Telefone / WhatsApp *")).toBeTruthy();

    fireEvent.change(document.getElementById("triage-channel")!, { target: { value: "email" } });
    await waitFor(() => expect(phone.getAttribute("aria-required")).toBe("false"));
    expect(screen.getByText("Telefone / WhatsApp (opcional)")).toBeTruthy();
  });

  it("trocar para e-mail limpa o erro de telefone anterior", async () => {
    mockFetch(() => jsonResponse({ ok: true, referenceCode: "PLM-TEST-0002" }));
    const { form } = await fillTriage("whatsapp");
    fireEvent.submit(form);
    await waitFor(() => expect(phoneError()).not.toBeNull());

    fireEvent.change(document.getElementById("triage-channel")!, { target: { value: "email" } });
    await waitFor(() => expect(phoneError()).toBeNull());
  });

  it("telefone malformado continua recusado pelo formato", async () => {
    const fetchMock = mockFetch(() => jsonResponse({ ok: true }));
    const { form } = await fillTriage("whatsapp", "123");
    fireEvent.submit(form);
    expect(await screen.findByText(/10 a 15 dígitos/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sem token Turnstile não envia", async () => {
    const fetchMock = mockFetch(() => jsonResponse({ ok: true }));
    const { form, turnstile } = await fillTriage("email");
    await turnstile.expire();
    fireEvent.submit(form);
    expect(await screen.findByText(/Aguarde a verificação de segurança/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Triagem: gate de maioridade", () => {
  it("menor de 18 não vê o formulário nem envia dados", () => {
    const fetchMock = mockFetch(() => jsonResponse({ ok: true }));
    render(<TriageForm />);
    fireEvent.click(screen.getByRole("button", { name: /Não, sou menor de 18/ }));
    expect(screen.getByText("Atendimento a Menores")).toBeTruthy();
    expect(document.querySelector("form")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
