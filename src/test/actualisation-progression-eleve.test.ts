import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { creerActualisationProgression } from "@/lib/actualisationProgressionEleve";

describe("relecture de la progression élève", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const banc = (ouvert: boolean) => {
    const etat = { ouvert }; const relire = vi.fn();
    return { etat, relire, a: creerActualisationProgression({ moduleOuvert: () => etat.ouvert, relire }) };
  };

  it("module ouvert : 50 réponses enregistrées ne relisent rien, une seule relecture à la fermeture", () => {
    const { etat, relire, a } = banc(true);
    for (let i = 0; i < 50; i++) { a.demander(); vi.advanceTimersByTime(1000); }
    expect(relire).not.toHaveBeenCalled();
    etat.ouvert = false; a.moduleFerme(); vi.advanceTimersByTime(250);
    expect(relire).toHaveBeenCalledTimes(1);
  });
  it("tableau de bord : une rafale est regroupée", () => {
    const { relire, a } = banc(false);
    a.demander(); a.demander(); a.demander(); vi.advanceTimersByTime(250);
    expect(relire).toHaveBeenCalledTimes(1);
  });
  it("module ouvert pendant le délai : la relecture est reportée, pas perdue", () => {
    const { etat, relire, a } = banc(false);
    a.demander(); etat.ouvert = true; vi.advanceTimersByTime(250);
    expect(relire).not.toHaveBeenCalled();
    etat.ouvert = false; a.moduleFerme(); vi.advanceTimersByTime(250);
    expect(relire).toHaveBeenCalledTimes(1);
  });
  it("retour par le bouton : pas de double relecture", () => {
    const { etat, relire, a } = banc(true);
    a.demander(); etat.ouvert = false; a.dejaRelue(); a.moduleFerme(); vi.advanceTimersByTime(1000);
    expect(relire).not.toHaveBeenCalled();
  });
});
