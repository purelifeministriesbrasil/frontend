import { fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { describe, expect, it } from "vitest";
import NewsletterSignup from "@/components/forms/NewsletterSignup";
import { siteConfig } from "@/lib/site-config";
import { installTurnstileStub, jsonResponse, mockFetch, sentBody } from "./helpers";

const NEUTRAL = /você receberá uma confirmação em breve/;

async function setup() {
  const turnstile = installTurnstileStub();
  render(<NewsletterSignup />);
  await turnstile.ready();
  const email = screen.getByLabelText("Seu e-mail") as HTMLInputElement;
  const submit = screen.getByRole("button", { name: "Inscrever-se" }) as HTMLButtonElement;
  return { turnstile, email, submit };
}

describe("Newsletter: Turnstile obrigatório (#40)", () => {
  it("sem token não envia nada e pede para aguardar a verificação", async () => {
    const fetchMock = mockFetch(() => jsonResponse({ ok: true }));
    const { email, submit } = await setup();
    fireEvent.input(email, { target: { value: "pessoa@example.com" } });
    fireEvent.click(submit);

    expect(fetchMock).not.toHaveBeenCalled();
    expect((await screen.findByRole("alert")).textContent).toMatch(/Aguarde a verificação de segurança/);
  });

  it("com token envia turnstileToken, e-mail e versão da política em JSON", async () => {
    const fetchMock = mockFetch(() => jsonResponse({ ok: true }));
    const { turnstile, email, submit } = await setup();
    fireEvent.input(email, { target: { value: "Pessoa@Example.com " } });
    await turnstile.solve("token-valido-1234");
    fireEvent.click(submit);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("https://api.test.invalid/api/forms/newsletter");
    expect((init as RequestInit).method).toBe("POST");
    expect(sentBody(fetchMock.mock.calls[0]!)).toEqual({
      email: "pessoa@example.com",
      policyVersion: siteConfig.privacyPolicyVersion,
      turnstileToken: "token-valido-1234",
    });
    expect(await screen.findByText(NEUTRAL)).toBeTruthy();
  });

  it("token expirado volta a bloquear o envio", async () => {
    const fetchMock = mockFetch(() => jsonResponse({ ok: true }));
    const { turnstile, email, submit } = await setup();
    fireEvent.input(email, { target: { value: "pessoa@example.com" } });
    await turnstile.solve();
    await turnstile.expire();
    fireEvent.click(submit);

    expect(fetchMock).not.toHaveBeenCalled();
    expect((await screen.findByRole("alert")).textContent).toMatch(/Aguarde a verificação/);
  });

  it("erro do widget também bloqueia o envio", async () => {
    const fetchMock = mockFetch(() => jsonResponse({ ok: true }));
    const { turnstile, email, submit } = await setup();
    fireEvent.input(email, { target: { value: "pessoa@example.com" } });
    await turnstile.solve();
    await turnstile.fail();
    fireEvent.click(submit);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("403 turnstile_failed: erro recuperável, widget renovado, formulário continua e reenvio funciona", async () => {
    let attempt = 0;
    const fetchMock = mockFetch(() => {
      attempt += 1;
      return attempt === 1
        ? jsonResponse({ error: "turnstile_failed", message: "Verificação de segurança falhou. Tente novamente." }, 403)
        : jsonResponse({ ok: true });
    });
    const { turnstile, email, submit } = await setup();
    fireEvent.input(email, { target: { value: "pessoa@example.com" } });
    await turnstile.solve("token-um-valido");
    fireEvent.click(submit);

    expect((await screen.findByRole("alert")).textContent).toMatch(/expirou ou falhou/);
    expect(turnstile.reset).toHaveBeenCalledTimes(1);
    expect(submit.disabled).toBe(false);

    // O token anterior é de uso único: sem novo token não há nova requisição.
    fireEvent.click(submit);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await turnstile.solve("token-dois-valido");
    fireEvent.click(submit);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(sentBody(fetchMock.mock.calls[1]!).turnstileToken).toBe("token-dois-valido");
    expect(await screen.findByText(NEUTRAL)).toBeTruthy();
  });

  it("erro de rede: mensagem de conexão e widget renovado", async () => {
    mockFetch(() => {
      throw new TypeError("Failed to fetch");
    });
    const { turnstile, email, submit } = await setup();
    fireEvent.input(email, { target: { value: "pessoa@example.com" } });
    await turnstile.solve();
    fireEvent.click(submit);

    expect((await screen.findByRole("alert")).textContent).toMatch(/Erro de conexão/);
    expect(turnstile.reset).toHaveBeenCalledTimes(1);
  });

  it("idempotência: cliques repetidos durante o envio geram uma única requisição", async () => {
    let release: (r: Response) => void = () => {};
    const fetchMock = mockFetch(() => new Promise<Response>((resolve) => (release = resolve)));
    const { turnstile, email, submit } = await setup();
    fireEvent.input(email, { target: { value: "pessoa@example.com" } });
    await turnstile.solve();

    fireEvent.click(submit);
    fireEvent.click(submit);
    fireEvent.submit(submit.closest("form")!);
    await waitFor(() => expect(submit.disabled).toBe(true));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    release(jsonResponse({ ok: true }));
    expect(await screen.findByText(NEUTRAL)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("honeypot preenchido não envia e responde como sucesso", async () => {
    const fetchMock = mockFetch(() => jsonResponse({ ok: true }));
    const { turnstile, email, submit } = await setup();
    fireEvent.input(email, { target: { value: "bot@example.com" } });
    fireEvent.input(document.getElementById("nl-website")!, { target: { value: "http://spam.invalid" } });
    await turnstile.solve();
    fireEvent.click(submit);

    expect(await screen.findByText(NEUTRAL)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("e-mail inválido não é enviado", async () => {
    const fetchMock = mockFetch(() => jsonResponse({ ok: true }));
    const { turnstile, email, submit } = await setup();
    fireEvent.input(email, { target: { value: "isto-nao-e-email" } });
    await turnstile.solve();
    fireEvent.submit(submit.closest("form")!);

    expect((await screen.findByRole("alert")).textContent).toMatch(/e-mail válido/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
