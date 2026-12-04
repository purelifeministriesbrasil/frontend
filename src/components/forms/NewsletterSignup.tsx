import React, { useEffect, useRef, useState } from "react";
import { Check } from "lucide-preact";
import { newsletterSchema } from "@/schemas";
import { compact, postJson } from "@/lib/api";
import { siteConfig } from "@/lib/site-config";
import Turnstile, { type TurnstileHandle } from "./Turnstile";

const NEUTRAL_MESSAGE = "Se o endereço informado puder receber mensagens, você receberá uma confirmação em breve.";
const WAIT_MESSAGE = "Aguarde a verificação de segurança ser concluída e tente novamente.";
const INVALID_EMAIL_MESSAGE = "Informe um e-mail válido.";

type Feedback = { kind: "error"; message: string } | null;

/**
 * Inscrição na newsletter (double opt-in). O envio exige token Turnstile válido: sem token não há requisição.
 * Antes da hidratação (sem JavaScript) o botão fica desabilitado e nenhum dado é enviado, nem por GET nem por POST.
 */
export default function NewsletterSignup() {
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const turnstileRef = useRef<TurnstileHandle>(null);
  const inFlight = useRef(false);

  useEffect(() => setReady(true), []);

  const handleSubmit = async (e: React.FormEvent) => {
    // Sempre bloqueia o envio nativo: o formulário nunca navega nem coloca o e-mail na URL.
    e.preventDefault();
    if (!ready || inFlight.current) return;
    setFeedback(null);

    // Honeypot preenchido: não envia e responde como sucesso para não instruir bots.
    if (website !== "") {
      setDone(true);
      return;
    }

    if (!turnstileToken) {
      setFeedback({ kind: "error", message: WAIT_MESSAGE });
      return;
    }

    const parsed = newsletterSchema.safeParse(
      compact({ email, policyVersion: siteConfig.privacyPolicyVersion, turnstileToken })
    );
    if (!parsed.success) {
      setFeedback({ kind: "error", message: INVALID_EMAIL_MESSAGE });
      return;
    }

    inFlight.current = true;
    setIsSubmitting(true);
    try {
      const response = await postJson("/api/forms/newsletter", parsed.data);
      if (response.ok) {
        setDone(true);
      } else if (response.error === "turnstile_failed") {
        setFeedback({ kind: "error", message: "A verificação de segurança expirou ou falhou. Conclua-a novamente e reenvie." });
      } else {
        setFeedback({ kind: "error", message: response.message });
      }
    } finally {
      // Tokens Turnstile são de uso único: renova após qualquer resposta, inclusive erro de rede.
      turnstileRef.current?.reset();
      inFlight.current = false;
      setIsSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="w-full max-w-md mx-auto" role="status" aria-live="polite">
        <div className="border border-[#C1BDA6]/40 bg-[#1C2530]/60 p-4 text-[#C1BDA6] font-montserrat text-sm flex items-center gap-2">
          <Check className="w-4 h-4 text-[#C1BDA6] shrink-0 stroke-[2.5]" aria-hidden="true" />
          <span>{NEUTRAL_MESSAGE}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md mx-auto">
      <div role="status" aria-live="polite" className={feedback ? "mb-4" : ""}>
        {feedback && (
          <div role="alert" className="border border-[#B42318]/40 bg-[#1C2530]/60 p-4 text-[#FF8E8E] font-montserrat text-sm">
            {feedback.message}
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="newsletter-form flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <label htmlFor="nl-email" className="sr-only">
              Seu e-mail
            </label>
            <input
              id="nl-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="Seu melhor e-mail"
              value={email}
              onInput={(ev) => setEmail(ev.currentTarget.value)}
              className="form-input w-full bg-white text-[#1C2530] text-sm py-3 px-4"
            />
          </div>

          {/* Honeypot oculto via CSS (§7.6) */}
          <div className="hp-field" aria-hidden="true">
            <label htmlFor="nl-website">Não preencha este campo</label>
            <input
              id="nl-website"
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onInput={(ev) => setWebsite(ev.currentTarget.value)}
            />
          </div>

          <button
            type="submit"
            disabled={!ready || isSubmitting}
            className="btn-primary shrink-0 whitespace-nowrap text-xs font-bold px-6 py-3"
          >
            {isSubmitting ? "Enviando..." : "Inscrever-se"}
          </button>
        </div>

        <div className="flex justify-center">
          <Turnstile ref={turnstileRef} action="newsletter" onToken={setTurnstileToken} />
        </div>
      </form>
      <p className="font-montserrat text-xs text-[#DEDEDE] text-center leading-relaxed">
        Ao se inscrever, você concorda com a{" "}
        <a href="/politica-de-privacidade/" className="underline hover:text-white">Política de Privacidade</a>.
      </p>
    </div>
  );
}
