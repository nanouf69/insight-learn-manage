import type { ResumeEnvoiLocation } from "../../supabase/functions/_shared/contratLocationEnvoi";
export const resumeFictif: ResumeEnvoiLocation = {
 version:'location-2026-12-18-v3', client:{nom:'Client Fictif',adresse:'1 rue Test, Lyon',telephone:'0102030405',email:'client@example.test'},
 examen:'taxi',prixTtc:'149',dateExamen:'2027-02-02',heureExamen:'10:30',option:'A',
 vehicule:{duParc:true,libelle:'KIA Sportage — HK-870-BF',immatriculation:'HK-870-BF'},
 police:{assureur:'Assureur fictif',numero:'POL-TEST',validiteDebut:'2026-01-01',validiteFin:'2027-12-31'},accordEcritAssureur:false,depotGarantie:500,
};
