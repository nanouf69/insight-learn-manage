import { describe, it, expect } from "vitest";
import { enqueueDraft, flushQueue, futureQueueKey, readQueue, assertFutureKey, stockageResistant, jetonBrouillon, type KV } from "@/lib/bilanFutureTransport";

const mem = (): KV & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: k => void m.delete(k) };
};
const r = { passageId: "rec-1", versionId: "ver-1", moduleId: 11, exerciseId: 600, ownerId: "u1" };

describe("isolated Bilan transport", () => {
  it("never uses a legacy key", () => {
    expect(futureQueueKey(r)).toBe("bilan-future:v1:u1:rec-1:ver-1");
    expect(() => assertFutureKey("module_11_exo_600")).toThrow();
  });
  it("ignores legacy queue entries and other accounts/versions", () => {
    const kv = mem();
    kv.setItem("module_11_exo_600", JSON.stringify([{ questionId: 104, answer: ["C"] }]));
    kv.setItem(futureQueueKey(r), JSON.stringify([{ ...r, receiptId: "rec-1", versionId: "ver-OLD", ownerId: "u1", questionId: 104, revision: 1, answer: ["C"], token: "t" }]));
    expect(readQueue(kv, r)).toEqual([]);
  });
  it("removes item only after server ack; stale refusal reported, not retried", async () => {
    const kv = mem();
    enqueueDraft(kv, r, { questionId: 104, revision: 1, answer: ["B"], token: "t1" });
    enqueueDraft(kv, r, { questionId: 114, revision: 1, answer: ["C"], token: "t2" });
    const calls: unknown[] = [];
    const res = await flushQueue(kv, r, async a => { calls.push(a); return a.p_question === 114 ? { error: { code: "P0493", message: "stale" } } : { error: null }; });
    expect(res.pending).toBe(0);
    expect(res.rejected.map(x => x.draft.questionId)).toEqual([114]);
    expect(calls.every((c: any) => c.p_receipt === "rec-1" && c.p_version === "ver-1")).toBe(true);
    expect(kv.m.has(futureQueueKey(r))).toBe(false);
  });
  it("keeps queue on transient error", async () => {
    const kv = mem();
    enqueueDraft(kv, r, { questionId: 104, revision: 1, answer: ["B"], token: "t1" });
    const res = await flushQueue(kv, r, async () => ({ error: { message: "network" } }));
    expect(res.pending).toBe(1);
  });
  it("confirmation de 104 préserve 114 ajoutée pendant l'envoi et sa reprise après reload", async () => {
    const kv = mem();
    enqueueDraft(kv, r, { questionId: 104, revision: 1, answer: ["B"], token: "t104" });
    let ack: ((value: { error: null }) => void) | undefined;
    const sent: number[] = [];
    const flushing = flushQueue(kv, r, args => {
      sent.push(args.p_question);
      return new Promise(resolve => { ack = resolve; });
    });
    enqueueDraft(kv, r, { questionId: 114, revision: 1, answer: ["C"], token: "t114" });
    ack?.({ error: null });
    expect((await flushing).pending).toBe(1);
    const reloaded = mem();
    reloaded.setItem(futureQueueKey(r), kv.getItem(futureQueueKey(r)) ?? "[]");
    expect(readQueue(reloaded, r)).toMatchObject([{ questionId: 114, answer: ["C"], token: "t114" }]);
    await flushQueue(reloaded, r, async args => { sent.push(args.p_question); return { error: null }; });
    expect(sent).toEqual([104, 114]);
    expect(readQueue(reloaded, r)).toEqual([]);
  });
  it.each([null, { code: "P0493", message: "refus" }])(
    "un accusé/refus de l'ancienne version ne supprime pas la nouvelle réponse (%j)", async error => {
      const kv = mem();
      enqueueDraft(kv, r, { questionId: 104, revision: 1, answer: ["B"], token: "old" });
      await flushQueue(kv, r, async () => {
        enqueueDraft(kv, r, { questionId: 104, revision: 2, answer: ["D"], token: "new" });
        return { error };
      });
      expect(readQueue(kv, r)).toMatchObject([{ questionId: 104, revision: 2, answer: ["D"], token: "new" }]);
    },
  );
  it("échec réseau de l'ancienne révision : elle reste en file avant la nouvelle (ordre exigé par le serveur)", async () => {
    const kv = mem();
    enqueueDraft(kv, r, { questionId: 104, revision: 1, answer: ["B"], token: "old" });
    await flushQueue(kv, r, async () => {
      enqueueDraft(kv, r, { questionId: 104, revision: 2, answer: ["D"], token: "new" });
      return { error: { message: "réseau" } };
    });
    expect(readQueue(kv, r).map(d => d.revision)).toEqual([1, 2]);
  });
  it("même numéro de révision et token remplacé ne valent pas confirmation de la nouvelle valeur", async () => {
    const kv = mem();
    enqueueDraft(kv, r, { questionId: 104, revision: 1, answer: ["B"], token: "old" });
    await flushQueue(kv, r, async () => {
      enqueueDraft(kv, r, { questionId: 104, revision: 1, answer: ["D"], token: "new" });
      return { error: null };
    });
    expect(readQueue(kv, r)).toMatchObject([{ questionId: 104, answer: ["D"], token: "new" }]);
  });
  it("une réponse ajoutée pendant un envoi attend l'envoi suivant, sans perdre la révision précédente", async () => {
    const kv = mem();
    enqueueDraft(kv, r, { questionId: 104, revision: 1, answer: ["B"], token: "104" });
    enqueueDraft(kv, r, { questionId: 114, revision: 1, answer: ["C"], token: "old114" });
    const sent: string[] = [];
    let ajoute = false;
    await flushQueue(kv, r, async args => {
      sent.push(`${args.p_question}:${args.p_revision}`);
      if (!ajoute) { ajoute = true; enqueueDraft(kv, r, { questionId: 114, revision: 2, answer: ["D"], token: "new114" }); }
      return { error: null };
    });
    expect(sent).toEqual(["104:1", "114:1"]);
    expect(readQueue(kv, r)).toMatchObject([{ questionId: 114, revision: 2, answer: ["D"], token: "new114" }]);
  });
});

/** Même règle que le serveur : une révision n'est acceptée que si elle suit exactement la précédente. */
function serveurFictif() {
  const dernier = new Map<number, { rev: number; token: string; answer: string }>();
  const lignes: string[] = [];
  const save = async (a: { p_question: number; p_revision: number; p_answer: string[]; p_token: string }) => {
    const d = dernier.get(a.p_question);
    if (d && d.rev === a.p_revision) return d.token === a.p_token && d.answer === JSON.stringify(a.p_answer) ? { error: null } : { error: { code: "P0493", message: "stale" } };
    if (a.p_revision !== (d?.rev ?? 0) + 1) return { error: { code: "P0493", message: "stale" } };
    dernier.set(a.p_question, { rev: a.p_revision, token: a.p_token, answer: JSON.stringify(a.p_answer) });
    lignes.push(`${a.p_question}:${a.p_revision}`);
    return { error: null };
  };
  return { save, lignes, dernier };
}

describe("cases cochées en rafale ou hors ligne", () => {
  it("trois appuis sur la même question sans réseau : aucune réponse refusée au retour du réseau", async () => {
    const kv = mem(); const srv = serveurFictif();
    const horsLigne = async () => ({ error: { message: "réseau" } });
    enqueueDraft(kv, r, { questionId: 104, revision: 1, answer: ["A"], token: "a" });
    await flushQueue(kv, r, horsLigne);
    enqueueDraft(kv, r, { questionId: 104, revision: 2, answer: ["A", "B"], token: "b" });
    await flushQueue(kv, r, horsLigne);
    enqueueDraft(kv, r, { questionId: 104, revision: 3, answer: ["B"], token: "c" });
    const res = await flushQueue(kv, r, srv.save);
    expect(res.rejected).toEqual([]);
    expect(res.pending).toBe(0);
    expect(srv.lignes).toEqual(["104:1", "104:2", "104:3"]);
    expect(srv.dernier.get(104)?.answer).toBe('["B"]');
  });
  it("un envoi repris après un délai dépassé (même jeton) n'est jamais refusé", async () => {
    const kv = mem(); const srv = serveurFictif();
    enqueueDraft(kv, r, { questionId: 104, revision: 1, answer: ["A"], token: "a" });
    await flushQueue(kv, r, async a => { await srv.save(a); return { error: { message: "délai dépassé" } }; });
    const res = await flushQueue(kv, r, srv.save);
    expect(res).toMatchObject({ pending: 0, rejected: [] });
  });
  it("stockage plein : la file reste en mémoire, part au serveur et rien n'est levé", async () => {
    const base = mem();
    let plein = true;
    const kv = stockageResistant(() => ({ ...base, setItem: (k, v) => { if (plein) throw new DOMException("plein", "QuotaExceededError"); base.setItem(k, v); } }));
    const srv = serveurFictif();
    expect(() => enqueueDraft(kv, r, { questionId: 104, revision: 1, answer: ["A"], token: "a" })).not.toThrow();
    expect(kv.degrade()).toBe(true);
    expect(readQueue(kv, r)).toHaveLength(1);
    expect((await flushQueue(kv, r, srv.save)).pending).toBe(0);
    expect(srv.lignes).toEqual(["104:1"]);
    expect(kv.degrade()).toBe(false);
    plein = false;
    enqueueDraft(kv, r, { questionId: 104, revision: 2, answer: [], token: "b" });
    expect(base.m.has(futureQueueKey(r))).toBe(true);
  });
  it("stockage totalement bloqué (lecture et écriture) : même comportement", async () => {
    const kv = stockageResistant(() => { throw new Error("SecurityError"); });
    const srv = serveurFictif();
    enqueueDraft(kv, r, { questionId: 114, revision: 1, answer: ["C"], token: "c" });
    expect((await flushQueue(kv, r, srv.save)).pending).toBe(0);
    expect(srv.lignes).toEqual(["114:1"]);
  });
  it("jeton d'opération généré même sans crypto.randomUUID", () => {
    const orig = crypto.randomUUID;
    (crypto as any).randomUUID = undefined;
    try { expect(jetonBrouillon()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/); }
    finally { (crypto as any).randomUUID = orig; }
  });
});
