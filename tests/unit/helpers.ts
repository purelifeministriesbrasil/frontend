import { act, waitFor } from "@testing-library/preact";
import { expect, vi } from "vitest";

type WidgetOptions = {
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => void;
};

/**
 * Substitui o `window.turnstile` real (nunca carrega challenges.cloudflare.com). Fixture sem dado real:
 * os tokens são strings arbitrárias de teste.
 */
export function installTurnstileStub() {
  let options: WidgetOptions | null = null;
  const reset = vi.fn();
  window.turnstile = {
    render: (_container: HTMLElement, opts: unknown) => {
      options = opts as WidgetOptions;
      return "widget-1";
    },
    reset,
    remove: vi.fn(),
  } as unknown as typeof window.turnstile;

  return {
    reset,
    /** Espera o componente renderizar o widget (o script é "carregado" de forma assíncrona). */
    ready: () => waitFor(() => expect(options).not.toBeNull()),
    solve: (token = "token-de-teste-valido") => act(() => options!.callback(token)),
    expire: () => act(() => options!["expired-callback"]()),
    fail: () => act(() => options!["error-callback"]()),
  };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** Instala um fetch simulado (nenhuma chamada de rede real) e o devolve para inspeção. */
export function mockFetch(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => handler(String(input), init ?? {}));
  vi.stubGlobal("fetch", fn);
  return fn;
}

export function sentBody(call: unknown[]): Record<string, unknown> {
  return JSON.parse(String((call[1] as RequestInit).body)) as Record<string, unknown>;
}
