import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const getSession = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: () => getSession(), onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) } },
}));
import BandeauConnexionExpiree from "@/components/comptabilite/BandeauConnexionExpiree";

describe("Bandeau connexion expirée (Comptabilité)", () => {
  it("prévient quand la connexion n'est plus active", async () => {
    getSession.mockResolvedValue({ data: { session: null }, error: null });
    render(<BandeauConnexionExpiree />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Votre connexion a expiré");
    expect(screen.getByRole("button", { name: "Se reconnecter" })).toBeInTheDocument();
  });
  it("n'affiche rien avec une connexion active", async () => {
    getSession.mockResolvedValue({ data: { session: { access_token: "t" } }, error: null });
    const { container } = render(<BandeauConnexionExpiree />);
    await Promise.resolve(); await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
  });
});
