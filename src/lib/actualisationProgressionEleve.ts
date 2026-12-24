/**
 * Relecture de la progression sur le tableau de bord élève.
 * Module ouvert : chaque réponse enregistrée émet un événement Realtime ; relire toute la
 * progression à chaque fois saturait la base (24/12). La demande est mémorisée et faite une
 * seule fois à la fermeture. La validation d'un quiz garde sa relecture immédiate (onModuleCompleted).
 */
export function creerActualisationProgression(o: { moduleOuvert: () => boolean; relire: () => void; delaiMs?: number }) {
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  let enAttente = false;
  const annuler = () => { if (minuterie) clearTimeout(minuterie); minuterie = undefined; };
  const demander = () => {
    if (o.moduleOuvert()) { enAttente = true; return; }
    annuler();
    minuterie = setTimeout(() => {
      minuterie = undefined;
      if (o.moduleOuvert()) { enAttente = true; return; }
      enAttente = false;
      o.relire();
    }, o.delaiMs ?? 250);
  };
  return {
    demander,
    /** Module fermé : une seule relecture si quelque chose a changé pendant qu'il était ouvert. */
    moduleFerme: () => { if (enAttente) demander(); },
    /** Une relecture complète vient d'être lancée par ailleurs (bouton retour). */
    dejaRelue: () => { enAttente = false; },
    annuler,
  };
}
