import { describe, expect, it } from "vitest";
import { CONTACT_SUBJECTS, DEFAULT_CONTACT_SUBJECT, resolveContactSubject } from "@/lib/contact-subjects";

describe("resolveContactSubject (#43)", () => {
  it.each([
    ["Conferencia", "Conferência"],
    ["Conferência", "Conferência"],
    ["conferencia anual 2027", "Conferência"],
    ["Editora", "Editora"],
    ["Campus", "Visita ao Campus"],
    ["Reunião Pastoral", "Visita ao Campus"],
    ["Dia de Imersão", "Visita ao Campus"],
    ["  visita-ao-campus ", "Visita ao Campus"],
    ["Viagem EUA", "Viagem EUA"],
    ["Programa Residencial", "Programa Residencial"],
    ["Online Vida Pura", "Online Vida Pura"],
    ["Geral", "Geral"],
  ])("%s → %s", (raw, expected) => {
    expect(resolveContactSubject(raw)).toBe(expected);
  });

  it.each([null, undefined, "", "desconhecido", "__proto__", "constructor", "toString", "<script>alert(1)</script>", "x".repeat(65)])(
    "valor ausente, inválido ou hostil (%s) → padrão seguro",
    (raw) => {
      expect(resolveContactSubject(raw as string | null | undefined)).toBe(DEFAULT_CONTACT_SUBJECT);
    }
  );

  it("sempre devolve um valor da lista fechada", () => {
    const allowed = new Set<string>(CONTACT_SUBJECTS.map((s) => s.value));
    for (const raw of ["Editora", "Campus", "zzz", "Reunião Pastoral", ""]) {
      expect(allowed.has(resolveContactSubject(raw))).toBe(true);
    }
  });
});
