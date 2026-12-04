import React, { useEffect, useRef, useState } from "react";
import { Check, Info } from "lucide-preact";
import { triageSubmissionSchema, type TriageSubmission } from "@/schemas";
import { compact, fieldErrors, newIdempotencyKey, postJson } from "@/lib/api";
import { siteConfig } from "@/lib/site-config";
import Checkbox from "../ui/Checkbox";
import Turnstile, { type TurnstileHandle } from "./Turnstile";

/** Estado de edição: o checkbox pode estar desmarcado; o schema só aceita `true` no envio. */
type TriageFormState = Omit<Partial<TriageSubmission>, "consent"> & { consent?: boolean };

export default function TriageForm() {
  const [step, setStep] = useState<number>(0);
  const [isAdult, setIsAdult] = useState<boolean | null>(null);
  const [formData, setFormData] = useState<TriageFormState>({
    programInterest: "residencial",
    profile: "para_mim",
    contactChannel: "whatsapp",
    policyVersion: siteConfig.privacyPolicyVersion,
  });
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileHandle>(null);
  // Mesma chave em retentativas: uma falha de rede após o commit não gera triagem duplicada.
  const idempotencyKey = useRef<string>(newIdempotencyKey());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const successRef = useRef<HTMLHeadingElement>(null);

  // Foco no resultado para leitores de tela e teclado (o formulário some ao enviar).
  useEffect(() => {
    if (submittedCode) successRef.current?.focus();
  }, [submittedCode]);

  // Step 0: Gate de Maioridade (§7.3)
  if (isAdult === false) {
    return (
      <div className="bg-white border border-[#DEDEDE] p-8 max-w-xl mx-auto text-center shadow-xs">
        <div className="w-12 h-12 bg-[#044A82] text-white rounded-full flex items-center justify-center mx-auto mb-4">
          <Info className="w-6 h-6 text-white stroke-[2.5]" />
        </div>
        <h2 className="font-ruda font-bold text-2xl text-[#1C2530] mb-3">Atendimento a Menores</h2>
        <p className="font-montserrat text-[#575757] text-sm leading-relaxed mb-6">
          Por razões de conformidade legal e proteção à privacidade, o formulário online é restrito a maiores de 18 anos.
          Se você é menor de idade e precisa de orientação bíblica, por favor peça a um dos seus pais ou responsável legal para entrar em contato diretamente pelo nosso atendimento pastoral.
        </p>
        <div className="border-t border-[#DEDEDE] pt-6">
          <p className="font-montserrat font-bold text-sm text-[#044A82]">
            E-mail pastoral: {siteConfig.contact.email}
          </p>
          <a
            href={siteConfig.contact.whatsapp.url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-montserrat font-bold text-sm text-[#044A82] underline mt-2 inline-block"
          >
            WhatsApp pastoral: {siteConfig.contact.whatsapp.display}
          </a>
        </div>
      </div>
    );
  }

  if (step === 0) {
    return (
      <div className="bg-white border border-[#DEDEDE] p-8 sm:p-12 max-w-xl mx-auto shadow-xs">
        <span className="font-montserrat text-xs uppercase tracking-widest text-[#044A82] font-bold block mb-2">
          Etapa de Verificação
        </span>
        <h2 className="font-ruda font-bold text-2xl sm:text-3xl text-[#1C2530] mb-4">
          Você tem 18 anos de idade ou mais?
        </h2>
        <p className="font-montserrat text-[#575757] text-sm leading-relaxed mb-4">
          Para garantir a conformidade jurídica da avaliação pastoral e proteger a privacidade do atendimento, confirme sua faixa etária.
        </p>
        <p className="font-montserrat text-xs text-[#1C2530] bg-[#F5F2EC] border-l-2 border-[#044A82] px-4 py-3 leading-relaxed mb-8">
          {siteConfig.residentialProgram.feeNotice}
        </p>
        <div className="flex flex-col sm:flex-row gap-4">
          <button
            type="button"
            onClick={() => {
              setIsAdult(true);
              setFormData((prev) => ({ ...prev, isAdult: true }));
              setStep(1);
            }}
            className="btn-primary flex-1 text-center py-3.5"
          >
            Sim, tenho 18 anos ou mais
          </button>
          <button
            type="button"
            onClick={() => setIsAdult(false)}
            className="btn-outline flex-1 text-center py-3.5"
          >
            Não, sou menor de 18
          </button>
        </div>
      </div>
    );
  }

  if (submittedCode) {
    return (
      <div className="bg-white border border-[#044A82]/30 p-8 sm:p-12 max-w-xl mx-auto text-center shadow-md">
        <div className="w-16 h-16 bg-[#1D6F42] text-white rounded-full flex items-center justify-center mx-auto mb-4">
          <Check className="w-8 h-8 text-white stroke-[2.5]" />
        </div>
        <h2 ref={successRef} tabIndex={-1} className="font-ruda font-bold text-2xl sm:text-3xl text-[#1C2530] mb-3 focus:outline-none">
          Solicitação Registrada com Sigilo
        </h2>
        <p className="font-montserrat text-[#575757] text-sm sm:text-base leading-relaxed mb-6">
          Sua mensagem foi recebida pela nossa equipe pastoral e criptografada com segurança de nível institucional.
        </p>
        <div className="bg-[#F5F2EC] p-4 border border-[#DEDEDE] mb-6">
          <span className="font-montserrat text-xs uppercase tracking-wider text-[#575757] block mb-1">
            Código de Referência Confidencial
          </span>
          <span className="font-mono font-bold text-lg text-[#044A82]">{submittedCode}</span>
        </div>
        <p className="font-montserrat text-xs text-[#575757] leading-relaxed mb-4">
          Nossa equipe entrará em contato exclusivamente através do canal selecionado em breve.
        </p>
        <p className="font-montserrat text-xs text-[#1C2530] leading-relaxed">
          Nenhum pagamento é necessário agora. A taxa de inscrição de {siteConfig.residentialProgram.registrationFeeFormatted} só é paga após a entrevista e a aprovação pastoral.
        </p>
      </div>
    );
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.currentTarget;
    const val = type === "checkbox" ? (e.currentTarget as HTMLInputElement).checked : value;
    setFormData((prev) => ({ ...prev, [name]: val }));
    // Dados alterados: a próxima tentativa é uma mensagem nova (chave nova). Retentativas sem edição reusam a chave.
    idempotencyKey.current = newIdempotencyKey();
    // Trocar o canal pode resolver (ou criar) a exigência de telefone: o erro antigo deixa de valer.
    const stale = name === "contactChannel" ? [name, "phone"] : [name];
    if (stale.some((key) => errors[key])) {
      setErrors((prev) => {
        const next = { ...prev };
        for (const key of stale) delete next[key];
        return next;
      });
    }
  };

  // WhatsApp e ligação só funcionam com um número; no canal e-mail o telefone é opcional (e-mail é sempre obrigatório).
  const phoneRequired = formData.contactChannel !== "email";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrors({});

    const result = triageSubmissionSchema.safeParse(compact({ ...formData, turnstileToken: turnstileToken ?? undefined }));
    if (!result.success) {
      const fields = fieldErrors(result.error);
      if (fields.turnstileToken) {
        delete fields.turnstileToken;
        fields.form = "Aguarde a verificação de segurança ser concluída e tente novamente.";
      }
      setErrors(fields);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await postJson<{ referenceCode: string }>("/api/forms/triagem", result.data, {
        idempotencyKey: idempotencyKey.current,
      });
      if (response.ok) {
        setSubmittedCode(response.data.referenceCode);
      } else {
        setErrors({
          ...(response.fields ?? {}),
          form:
            response.status === 0 || response.status >= 500
              ? `${response.message} Se preferir, escreva para ${siteConfig.contact.email}.`
              : response.message,
        });
      }
    } finally {
      turnstileRef.current?.reset();
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white border border-[#DEDEDE] p-8 sm:p-12 max-w-2xl mx-auto shadow-xs">
      <div className="mb-8 border-b border-[#DEDEDE] pb-6">
        <span className="font-montserrat text-xs uppercase tracking-widest text-[#044A82] font-bold block mb-1">
          Formulário Confidencial
        </span>
        <h2 className="font-ruda font-bold text-2xl sm:text-3xl text-[#1C2530]">
          Solicitação de Triagem e Aconselhamento
        </h2>
        <p className="font-montserrat text-[#575757] text-xs sm:text-sm mt-2">
          Suas informações trafegam por conexão segura, são guardadas criptografadas e só são lidas pela equipe pastoral, sob sigilo.
        </p>
      </div>

      {errors.form && (
        <div role="alert" aria-live="assertive" className="p-4 mb-6 bg-red-50 border border-red-200 text-red-700 text-sm font-montserrat">
          {errors.form}
        </div>
      )}

      <div className="space-y-6">
        {/* Programa de Interesse */}
        <div>
          <label htmlFor="triage-program" className="form-label">
            Programa de Interesse *
          </label>
          <select
            id="triage-program"
            name="programInterest"
            value={formData.programInterest}
            onChange={handleChange}
            className="form-input"
            aria-describedby={errors.programInterest ? "triage-error-programInterest" : undefined}
          >
            <option value="residencial">Programa Residencial (Presencial em Goiás)</option>
            <option value="online">Online Vida Pura (Homens)</option>
            <option value="esposas">Online Vida Pura (Esposas)</option>
            <option value="indefinido">Ainda não sei / Preciso de orientação</option>
          </select>
          {errors.programInterest && (
            <div id="triage-error-programInterest" role="alert" className="field-error">
              {errors.programInterest}
            </div>
          )}
        </div>

        {/* Perfil do Solicitante */}
        <div>
          <label htmlFor="triage-profile" className="form-label">
            Você está buscando ajuda para quem? *
          </label>
          <select
            id="triage-profile"
            name="profile"
            value={formData.profile}
            onChange={handleChange}
            className="form-input"
            aria-describedby={errors.profile ? "triage-error-profile" : undefined}
          >
            <option value="para_mim">Para mim mesmo</option>
            <option value="para_meu_conjuge">Para meu esposo / cônjuge</option>
            <option value="para_um_familiar">Para um familiar (filho, irmão, parente)</option>
            <option value="sou_lider">Sou pastor / líder buscando orientar um membro</option>
          </select>
          {errors.profile && (
            <div id="triage-error-profile" role="alert" className="field-error">
              {errors.profile}
            </div>
          )}
        </div>

        {/* Nome Completo */}
        <div>
          <label htmlFor="triage-fullname" className="form-label">
            Nome Completo *
          </label>
          <input
            id="triage-fullname"
            name="fullName"
            type="text"
            required
            aria-required="true"
            autoComplete="name"
            value={formData.fullName || ""}
            onChange={handleChange}
            placeholder="Seu nome"
            className="form-input"
            aria-invalid={!!errors.fullName}
            aria-describedby={errors.fullName ? "triage-error-fullName" : undefined}
          />
          {errors.fullName && (
            <div id="triage-error-fullName" role="alert" className="field-error">
              {errors.fullName}
            </div>
          )}
        </div>

        {/* E-mail e Telefone */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="triage-email" className="form-label">
              Seu E-mail *
            </label>
            <input
              id="triage-email"
              name="email"
              type="email"
              required
              aria-required="true"
              autoComplete="email"
              value={formData.email || ""}
              onChange={handleChange}
              placeholder="seu@email.com"
              className="form-input"
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? "triage-error-email" : undefined}
            />
            {errors.email && (
              <div id="triage-error-email" role="alert" className="field-error">
                {errors.email}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="triage-phone" className="form-label">
              {phoneRequired ? "Telefone / WhatsApp *" : "Telefone / WhatsApp (opcional)"}
            </label>
            <input
              id="triage-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={formData.phone || ""}
              onChange={handleChange}
              placeholder="61900000000"
              className="form-input"
              aria-required={phoneRequired}
              aria-invalid={!!errors.phone}
              aria-describedby={errors.phone ? "triage-hint-phone triage-error-phone" : "triage-hint-phone"}
            />
            <p id="triage-hint-phone" className="font-montserrat text-xs text-[#575757] mt-1">
              {phoneRequired
                ? "Necessário para que possamos falar com você pelo canal escolhido. Prefere não informar? Escolha E-mail."
                : "Opcional. Informe apenas se quiser que também possamos ligar ou enviar WhatsApp."}
            </p>
            {errors.phone && (
              <div id="triage-error-phone" role="alert" className="field-error">
                {errors.phone}
              </div>
            )}
          </div>
        </div>

        {/* Canal Preferencial de Contato */}
        <div>
          <label htmlFor="triage-channel" className="form-label">
            Como você prefere que façamos contato? *
          </label>
          <select
            id="triage-channel"
            name="contactChannel"
            value={formData.contactChannel}
            onChange={handleChange}
            className="form-input"
            aria-describedby={errors.contactChannel ? "triage-error-contactChannel" : undefined}
          >
            <option value="whatsapp">WhatsApp (Mais rápido e discreto)</option>
            <option value="email">E-mail</option>
            <option value="telefone">Ligação Telefônica</option>
          </select>
          {errors.contactChannel && (
            <div id="triage-error-contactChannel" role="alert" className="field-error">
              {errors.contactChannel}
            </div>
          )}
        </div>

        {/* Relato Opcional */}
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 mb-1">
            <label htmlFor="triage-report" className="form-label mb-0">
              Relato Breve da Situação (Opcional)
            </label>
            <span className="font-montserrat text-xs text-[#575757] whitespace-nowrap">Máximo 2000 caracteres</span>
          </div>
          <textarea
            id="triage-report"
            name="report"
            rows={4}
            maxLength={2000}
            autoComplete="off"
            value={formData.report || ""}
            onChange={handleChange}
            placeholder="Se desejar, compartilhe brevemente a sua busca ou momento de vida. Você não é obrigado a relatar nada para solicitar ajuda."
            className="form-input resize-none"
            aria-invalid={!!errors.report}
            aria-describedby={errors.report ? "triage-error-report" : undefined}
          />
          {errors.report && (
            <div id="triage-error-report" role="alert" className="field-error">
              {errors.report}
            </div>
          )}
        </div>

        {/* Termo de Consentimento Explícito */}
        <div className="pt-2">
          <Checkbox
            name="consent"
            checked={formData.consent === true}
            onChange={(checked) => {
              setFormData((prev) => ({ ...prev, consent: checked }));
              if (errors.consent) {
                setErrors((prev) => {
                  const next = { ...prev };
                  delete next.consent;
                  return next;
                });
              }
            }}
            aria-describedby={errors.consent ? "triage-error-consent" : undefined}
            label={
              <span>
                Concordo expressamente com a{" "}
                <a
                  href="/politica-de-privacidade/"
                  className="text-[#044A82] underline font-bold hover:text-[#033863] transition-colors"
                  target="_blank"
                  rel="noreferrer"
                >
                  Política de Privacidade
                </a>{" "}
                (versão {siteConfig.privacyPolicyVersion}) e autorizo o contato confidencial da equipe pastoral.
              </span>
            }
          />
          {errors.consent && (
            <div id="triage-error-consent" role="alert" className="field-error mt-2">
              {errors.consent}
            </div>
          )}
        </div>

        <Turnstile ref={turnstileRef} action="triage" onToken={setTurnstileToken} />

        <button
          type="submit"
          disabled={isSubmitting}
          className="btn-primary w-full text-center py-4 text-xs font-bold tracking-wider mt-4 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {isSubmitting ? (
            <>
              <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
              <span>Enviando com segurança...</span>
            </>
          ) : (
            "Enviar Solicitação Confidencial"
          )}
        </button>
      </div>
    </form>
  );
}
