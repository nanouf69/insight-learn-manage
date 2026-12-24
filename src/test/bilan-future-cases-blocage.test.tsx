// @vitest-environment happy-dom
/** Cases du Bilan examen : une case se coche toujours, même stockage plein, réseau coupé ou envoi sans réponse. Données fictives. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const server = { rev: {} as Record<string, number>, drafts: {} as Record<string, string[]>, refus: 0, submitted: null as null | { correct_count: number; question_count: number }, horsLigne: false, bloque: null as null | Promise<void> };
const QUESTIONS = [
  { id: 62, enonce: "Question fictive 1", choix: [{ lettre: "A", texte: "Oui" }, { lettre: "B", texte: "Non" }, { lettre: "C", texte: "Peut-être" }] },
  { id: 64, enonce: "Question fictive 2", choix: [{ lettre: "A", texte: "Oui" }, { lettre: "B", texte: "Non" }] },
];
async function rpc(name: string, a: any) {
  if (name === "bilan_future_open") return { data: { id: "rcpt-blocage", version_id: "ver-1" }, error: null };
  if (name === "bilan_future_questions") return { data: { version_id: "ver-1", questions: QUESTIONS }, error: null };
  if (name === "bilan_future_resume") return { data: { version_id: "ver-1", answers: Object.fromEntries(Object.entries(server.drafts).map(([k, v]) => [k, { answer: v, revision: server.rev[k] }])), submitted: !!server.submitted }, error: null };
  if (name === "bilan_future_correction") return { data: null, error: { code: "x" } };
  if (name === "bilan_future_save_draft") {
    if (server.horsLigne) return { data: null, error: { message: "Failed to fetch" } };
    if (server.bloque) await server.bloque;
    const k = String(a.p_question);
    // Même règle que le serveur : la révision doit suivre exactement la précédente.
    if (a.p_revision !== (server.rev[k] ?? 0) + 1) { server.refus++; return { data: null, error: { code: "P0493", message: "stale" } }; }
    server.rev[k] = a.p_revision; server.drafts[k] = a.p_answer;
    return { data: null, error: null };
  }
  return { data: null, error: { code: "42883" } };
}
function from(table: string) {
  const q: any = { select: () => q, eq: () => q, maybeSingle: () => Promise.resolve({ data: table === "bilan_future_submissions" ? server.submitted : null, error: null }), then: (res: any) => res({ data: [], error: null }) };
  return q;
}
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (n: string, a: any) => rpc(n, a), from: (t: string) => from(t) } }));

import { BilanFutureExam } from "@/components/cours-en-ligne/BilanFutureExam";

const choix = (qid: number, l: string) => document.querySelector(`[data-question-id="${qid}"] [data-choix="${l}"]`) as HTMLButtonElement;
const coche = (qid: number, l: string) => choix(qid, l).getAttribute("data-selected") === "1";
const ouvrir = async () => { render(<BilanFutureExam moduleId={5} ownerId="u-blocage" />); await screen.findByText("Question fictive 1"); };

beforeEach(() => { server.rev = {}; server.drafts = {}; server.refus = 0; server.submitted = null; server.horsLigne = false; server.bloque = null; localStorage.clear(); });
afterEach(() => vi.restoreAllMocks());

describe("Bilan examen — une case se coche toujours", () => {
  it("stockage de l'appareil plein : la case se coche, la réponse part au serveur, un message l'explique", async () => {
    await ouvrir();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("plein", "QuotaExceededError"); });
    server.horsLigne = true;
    fireEvent.click(choix(62, "B"));
    expect(coche(62, "B")).toBe(true);
    expect((await screen.findByTestId("bilan-enregistrement-retard")).textContent).toMatch(/bien cochées/);
    server.horsLigne = false;
    window.dispatchEvent(new Event("online"));
    await waitFor(() => expect(server.drafts["62"]).toEqual(["B"]));
    await waitFor(() => expect(screen.queryByTestId("bilan-enregistrement-retard")).toBeNull());
  });

  it("cocher/décocher en rafale sans réseau puis réseau rétabli : aucun refus, dernière réponse enregistrée", async () => {
    await ouvrir();
    server.horsLigne = true;
    for (const l of ["A", "B", "A", "C", "B", "B"]) fireEvent.click(choix(62, l));
    fireEvent.click(choix(64, "A"));
    expect([coche(62, "A"), coche(62, "B"), coche(62, "C"), coche(64, "A")]).toEqual([false, true, true, true]);
    expect((await screen.findByTestId("bilan-enregistrement-retard")).textContent).toMatch(/attendent encore/);
    server.horsLigne = false;
    window.dispatchEvent(new Event("online"));
    await waitFor(() => expect(server.drafts).toEqual({ "62": ["B", "C"], "64": ["A"] }));
    expect(server.refus).toBe(0);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("réponses cochées pendant un envoi : elles partent dès la fin de cet envoi, sans nouveau clic", async () => {
    await ouvrir();
    let liberer!: () => void;
    server.bloque = new Promise<void>(r => { liberer = r; });
    fireEvent.click(choix(62, "A"));
    fireEvent.click(choix(62, "B"));
    fireEvent.click(choix(64, "B"));
    expect([coche(62, "A"), coche(62, "B"), coche(64, "B")]).toEqual([true, true, true]);
    server.bloque = null; liberer();
    await waitFor(() => expect(server.drafts).toEqual({ "62": ["A", "B"], "64": ["B"] }));
    expect(server.refus).toBe(0);
  });

  it("envoi qui ne répond jamais : les cases restent cochables et l'envoi reprend après le délai", async () => {
    await ouvrir();
    vi.useFakeTimers();
    try {
      server.bloque = new Promise<void>(() => {});
      fireEvent.click(choix(62, "A"));
      fireEvent.click(choix(64, "A"));
      expect([coche(62, "A"), coche(64, "A")]).toEqual([true, true]);
      server.bloque = null;
      await vi.advanceTimersByTimeAsync(21_000);
      await vi.advanceTimersByTimeAsync(11_000);
    } finally { vi.useRealTimers(); }
    await waitFor(() => expect(server.drafts["64"]).toEqual(["A"]));
  });

  it("matière déjà remise : lecture seule annoncée clairement, aucune écriture", async () => {
    server.submitted = { correct_count: 1, question_count: 2 }; server.drafts = { "62": ["A"], "64": ["B"] }; server.rev = { "62": 1, "64": 1 };
    await ouvrir();
    expect((await screen.findByTestId("bilan-lecture-seule")).textContent).toMatch(/lecture seule/);
    expect(choix(62, "B").disabled).toBe(true);
    fireEvent.click(choix(62, "B"));
    expect(server.rev["62"]).toBe(1);
  });

  it("le « Récapitulatif des remises » n'est plus affiché au-dessus des questions", async () => {
    await ouvrir();
    expect(screen.queryByText("Récapitulatif des remises")).toBeNull();
  });
});
