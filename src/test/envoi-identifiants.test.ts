import { beforeEach, describe, expect, it, vi } from "vitest";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke } },
}));

import { envoyerIdentifiantsApprenant } from "@/lib/envoiIdentifiants";

describe("envoi des identifiants depuis une session", () => {
  beforeEach(() => invoke.mockReset());

  it("sans compte : crée et lie le compte, qui déclenche l'envoi du lien", async () => {
    invoke.mockResolvedValue({ data: { success: true, emailSent: true }, error: null });

    await expect(envoyerIdentifiantsApprenant({
      id: "fiche-fictive",
      email: "  eleve.fictif@example.fr ",
      auth_user_id: null,
    })).resolves.toEqual({ compteCree: true, email: "eleve.fictif@example.fr" });

    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("create-apprenant-account", {
      body: { apprenant_id: "fiche-fictive", email: "eleve.fictif@example.fr" },
    });
    expect(JSON.stringify(invoke.mock.calls[0])).not.toContain("password");
  });

  it("compte existant : renvoie seulement le lien, sans recréer le compte", async () => {
    invoke.mockResolvedValue({ data: { success: true, emailSent: true }, error: null });

    await expect(envoyerIdentifiantsApprenant({
      id: "fiche-fictive",
      email: "eleve.fictif@example.fr",
      auth_user_id: "compte-fictif",
    }, { debloquer: true })).resolves.toEqual({ compteCree: false, email: "eleve.fictif@example.fr" });

    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("resend-credentials", {
      body: { apprenant_id: "fiche-fictive", reset_password: false, debloquer: true },
    });
  });

  it("compte créé mais mail non confirmé : erreur explicite, aucun second envoi immédiat", async () => {
    invoke.mockResolvedValue({
      data: { success: true, emailSent: false, message: "Compte créé, mais e-mail non envoyé." },
      error: null,
    });

    await expect(envoyerIdentifiantsApprenant({
      id: "fiche-fictive",
      email: "eleve.fictif@example.fr",
      auth_user_id: null,
    })).rejects.toThrow("Compte créé, mais e-mail non envoyé.");
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke.mock.calls[0][0]).toBe("create-apprenant-account");
  });

  it("refus du serveur : affiche la vraie cause et ne tente pas l'autre service", async () => {
    invoke.mockResolvedValue({
      data: null,
      error: Object.assign(new Error("Réponse générique"), {
        context: new Response(JSON.stringify({ error: "Cet apprenant n'a pas de compte" }), { status: 400 }),
      }),
    });

    await expect(envoyerIdentifiantsApprenant({
      id: "fiche-fictive",
      email: "eleve.fictif@example.fr",
      auth_user_id: "compte-fictif",
    })).rejects.toThrow("Cet apprenant n'a pas de compte");
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it("adresse absente : aucun appel et aucun compte inventé", async () => {
    await expect(envoyerIdentifiantsApprenant({
      id: "fiche-fictive",
      email: null,
      auth_user_id: null,
    })).rejects.toThrow("adresse e-mail");
    expect(invoke).not.toHaveBeenCalled();
  });
});
