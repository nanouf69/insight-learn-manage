import { describe, it, expect } from "vitest";
import { lienCliquable } from "./PreparationAuditDiscours";
import { DISCOURS_AUDIT } from "@/lib/qualiopi/discoursAudit";

describe("préparation audit", () => {
  it("couvre les 32 indicateurs une seule fois", () => {
    expect(DISCOURS_AUDIT.map((d) => d.numero)).toEqual(Array.from({ length: 32 }, (_, i) => i + 1));
  });
  it("résout les liens publics et CRM sans en inventer", () => {
    expect(lienCliquable("/formation-vtc")).toBe("https://ftransport.fr/formation-vtc");
    expect(lienCliquable("/pre-information")).toBe("https://gestion.ftransport.fr/pre-information");
    expect(lienCliquable("dossier agrément")).toBeNull();
  });
});
