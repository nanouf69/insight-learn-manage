import { describe, expect, it } from "vitest";
import { construireConvocationHtml, corpsConvocationAvecAccueil, texteAccueilConvocation } from "@/lib/convocationFormation";
import { corpsConfirmation } from "../../supabase/functions/resend-confirmations/modele";

const acces = { statut: "pendant" as const, debut: new Date("2026-11-02T09:00:00"), fin: new Date("2026-11-27T16:00:00"), autorise: true };
const base = {
  intituleFormation: "Formation fictive",
  presentiel: true,
  dateDebut: "2 novembre 2026",
  dateFin: "27 novembre 2026",
  lieu: "86 Route de Genas, 69003 Lyon",
  acces,
  corpsModele: "<p>🕐 <strong>Horaires de la première semaine :</strong> de 8h45 à 12h et de 13h à 16h.</p>",
};

describe("convocations : arrivée à 8h45, sans mention de 9h", () => {
  it("distingue l'accueil des horaires dans la convocation professionnelle", () => {
    const html = construireConvocationHtml({ ...base, horaires: "09:00 – 16:00" });
    expect(html).toContain("Accueil");
    expect(html).toContain("8h45");
    expect(html).toContain("8h45 – 16:00");
    expect(html).not.toMatch(/9h00|09:00|début de la formation à 9h/i);
    expect(html).toContain("de 8h45 à 12h");
  });

  it("n'ajoute pas d'accueil à 8h45 aux cours du soir", () => {
    expect(texteAccueilConvocation("17h–21h")).toBeNull();
    const html = construireConvocationHtml({ ...base, horaires: "17h–21h" });
    expect(html).not.toContain("Accueil : 8h45");
  });

  it("corrige aussi le texte simple du composer CRM, sans dupliquer l'accueil", () => {
    const corps = corpsConvocationAvecAccueil("Horaires : de 9h00 a 12h et de 13h a 17h<br>Adresse : Lyon");
    expect(corps).toContain("Accueil : 8h45");
    expect(corps).toContain("Horaires : de 8h45 a 12h");
    expect(corps).not.toMatch(/9h00|09:00/);
    expect(corpsConvocationAvecAccueil(corps).match(/Accueil : 8h45/g)).toHaveLength(1);
    expect(corpsConvocationAvecAccueil("Horaires : 17h-21h")).not.toContain("8h45");
  });

  it("la confirmation pratique groupée annonce 8h45 sans mention de 9h", () => {
    const html = corpsConfirmation({ cle: "fictif", apprenant_id: "fictif", nom: "Élève fictif", email: "fictif@example.invalid", type: "vtc", date: "2026-12-30", creneau: "journee", sujet: "Fictif" });
    expect(html).toContain("Accueil : 8h45");
    expect(html).not.toMatch(/9h00|09:00|de 9h à 17h/i);
  });

  it("affiche toujours les horaires quand la session n'en a aucun d'enregistré", () => {
    const pratique = "<p>La journée aura lieu de 9h à 12h puis de 13h à 16h.</p>";
    const jour = construireConvocationHtml({ ...base, horaires: null, corpsModele: `<p>🕐 <strong>Horaires :</strong> 8h45 - 12h / 13h - 16h</p>${pratique}` });
    expect(jour).toContain("8h45 - 12h / 13h - 16h");
    expect(jour).toContain("de 8h45 à 12h puis de 13h à 16h");
    expect(jour).not.toMatch(/à confirmer par l'administration<\/em><\/td><\/tr>\s*<tr><td[^>]*>Lieu/);
    expect(jour).not.toMatch(/(?<!\d)9h/);
    expect(construireConvocationHtml({ ...base, horaires: null, corpsModele: "" })).toContain("8h45 – 12h / 13h – 16h");
    const soir = construireConvocationHtml({ ...base, horaires: null, corpsModele: "", soir: true });
    expect(soir).toContain("17h – 21h");
    expect(soir).not.toContain("8h45");
  });
});
