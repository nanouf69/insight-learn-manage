import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const upload = vi.hoisted(() => vi.fn());
const conversion = vi.hoisted(() => vi.fn());
vi.mock("@/lib/documentUpload", () => ({ uploadInscriptionDocument: upload }));
vi.mock("@/lib/photoDepuisFichier", async (orig) => ({ ...(await orig<typeof import("@/lib/photoDepuisFichier")>()), jpegDepuisFichier: conversion }));
vi.mock("@/integrations/supabase/client", () => {
  const requete: any = { select: () => requete, eq: () => requete, order: () => requete, limit: async () => ({ data: [], error: null }) };
  return { supabase: { from: () => requete, storage: { from: () => ({ createSignedUrl: async () => ({ data: null, error: new Error("x") }) }) } } };
});
import { IdentityConfirmModal } from "@/components/cours-en-ligne/IdentityConfirmModal";
import { refusFichierPhoto, TAILLE_MAX_PHOTO_OCTETS } from "@/lib/photoDepuisFichier";

const jpeg = new File([new Uint8Array([1, 2, 3])], "photo-identite.jpg", { type: "image/jpeg" });
const ouvrir = (onConfirm = vi.fn()) => render(<IdentityConfirmModal show apprenantId="dossier-fictif" prenom="Test" nom="FICTIF" onConfirm={onConfirm} onDeny={async () => ({ ok: true })} />);

describe("Photo d'identité choisie dans le téléphone", () => {
  beforeEach(() => { upload.mockReset(); conversion.mockReset(); });

  it("refuse un fichier qui n'est pas une photo, vide ou trop lourd", () => {
    expect(refusFichierPhoto({ type: "application/pdf", size: 10, name: "a.pdf" })).toContain("pas une photo");
    expect(refusFichierPhoto({ type: "image/png", size: 0 })).toContain("vide");
    expect(refusFichierPhoto({ type: "image/jpeg", size: TAILLE_MAX_PHOTO_OCTETS + 1 })).toContain("trop lourde");
    expect(refusFichierPhoto({ type: "image/jpeg", size: 1000 })).toBeNull();
    expect(refusFichierPhoto({ type: "", size: 1000, name: "IMG_1.HEIC" })).toBeNull();
  });

  it("sans photo au dossier : la photo choisie n'est enregistrée qu'au clic, puis la confirmation s'ouvre", async () => {
    conversion.mockResolvedValue({ dataUrl: "data:image/jpeg;base64,AQID", fichier: jpeg });
    upload.mockResolvedValue({});
    const onConfirm = vi.fn();
    ouvrir(onConfirm);
    const champ = await screen.findByLabelText("Choisir une photo (téléphone ou ordinateur)");
    expect(champ.getAttribute("capture")).toBeNull();
    const oui = screen.getByRole("button", { name: /Oui, c'est bien moi/ });
    expect(oui).toBeDisabled();
    fireEvent.change(champ, { target: { files: [new File(["x"], "galerie.png", { type: "image/png" })] } });
    const enregistrer = await screen.findByRole("button", { name: "Enregistrer la photo" });
    expect(upload).not.toHaveBeenCalled();
    expect(oui).toBeDisabled();
    fireEvent.click(enregistrer);
    await screen.findByText("Photo enregistrée");
    const form = upload.mock.calls[0][0] as FormData;
    expect(form.get("type_document")).toBe("photo_identite");
    expect(form.get("apprenant_id")).toBe("dossier-fictif");
    expect((form.get("file") as File).type).toBe("image/jpeg");
    await waitFor(() => expect(oui).not.toBeDisabled());
    fireEvent.click(oui);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("un PDF ou une photo illisible affiche un refus et n'enregistre rien", async () => {
    ouvrir();
    const champ = await screen.findByLabelText("Choisir une photo (téléphone ou ordinateur)");
    fireEvent.change(champ, { target: { files: [new File(["x"], "doc.pdf", { type: "application/pdf" })] } });
    expect(await screen.findByText(/n’est pas une photo/)).toBeTruthy();
    conversion.mockRejectedValue(new Error("Image illisible"));
    fireEvent.change(champ, { target: { files: [new File(["x"], "a.png", { type: "image/png" })] } });
    expect(await screen.findByText(/ne peut pas être lue/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Enregistrer la photo" })).toBeNull();
    expect(upload).not.toHaveBeenCalled();
  });
});
