import { describe, expect, it } from "vitest";
import { bilanEnvoiMails, resultatEnvoiMail } from "@/lib/envoiMailSession";

describe("résultat d'un envoi de mail depuis une session", () => {
  it("un mail ignoré par la protection 24 h n'est jamais annoncé comme envoyé", () => {
    expect(resultatEnvoiMail({ success: true, skipped: true })).toBe("doublon");
  });
  it("un envoi accepté est envoyé", () => {
    expect(resultatEnvoiMail({ success: true })).toBe("envoye");
  });
  it("erreur, réponse vide ou refus = échec", () => {
    expect(resultatEnvoiMail(null)).toBe("echec");
    expect(resultatEnvoiMail({ success: false })).toBe("echec");
    expect(resultatEnvoiMail({ success: true }, new Error("réseau"))).toBe("echec");
  });
  it("le bilan distingue envoyés, non renvoyés et échecs", () => {
    expect(bilanEnvoiMails(2, 0, 0)).toBe("2 envoyé(s).");
    expect(bilanEnvoiMails(0, 3, 1)).toBe("0 envoyé(s), 3 non renvoyé(s) car déjà envoyé(s) depuis moins de 24 h, 1 échec(s).");
  });
});
