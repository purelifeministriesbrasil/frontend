/** Assuntos do formulário de contato (valor enviado à API → rótulo exibido). Lista fechada. */
export const CONTACT_SUBJECTS = [
  { value: "Geral", label: "Informações Gerais" },
  { value: "Programa Residencial", label: "Dúvidas sobre o Programa Residencial" },
  { value: "Online Vida Pura", label: "Dúvidas sobre o Online Vida Pura" },
  { value: "Conferência", label: "Conferência Anual 2027" },
  { value: "Editora", label: "Editora e Livros" },
  { value: "Visita ao Campus", label: "Agendamento de Visita ao Campus" },
  { value: "Viagem EUA", label: "Viagem PLM aos EUA" },
] as const;

export type ContactSubject = (typeof CONTACT_SUBJECTS)[number]["value"];

export const DEFAULT_CONTACT_SUBJECT: ContactSubject = "Geral";

const MAX_PARAM_LENGTH = 64;

/** Chave normalizada (sem acento, minúsculas, separadores unificados) → assunto existente. */
const ALLOWED: Readonly<Record<string, ContactSubject>> = {
  geral: "Geral",
  "informacoes gerais": "Geral",
  "programa residencial": "Programa Residencial",
  residencial: "Programa Residencial",
  "online vida pura": "Online Vida Pura",
  "vida pura": "Online Vida Pura",
  conferencia: "Conferência",
  "conferencia anual 2027": "Conferência",
  editora: "Editora",
  "visita ao campus": "Visita ao Campus",
  campus: "Visita ao Campus",
  // Links da Home/Campus sem opção própria no formulário: o contato é uma visita.
  "reuniao pastoral": "Visita ao Campus",
  "dia de imersao": "Visita ao Campus",
  "viagem eua": "Viagem EUA",
  viagem: "Viagem EUA",
};

function normalize(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[\s+_-]+/g, " ")
    .trim();
}

/**
 * Converte o valor bruto de `?assunto=` em um assunto da lista fechada. Ausente, longo demais ou desconhecido
 * resulta no padrão seguro; o texto recebido nunca é repassado ao formulário.
 */
export function resolveContactSubject(raw: string | null | undefined): ContactSubject {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_PARAM_LENGTH) return DEFAULT_CONTACT_SUBJECT;
  const key = normalize(raw);
  return Object.hasOwn(ALLOWED, key) ? ALLOWED[key]! : DEFAULT_CONTACT_SUBJECT;
}
