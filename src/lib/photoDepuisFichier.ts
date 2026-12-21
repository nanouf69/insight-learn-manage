// Photo d'identité choisie dans le téléphone (galerie/fichiers) : contrôlée puis réduite en JPEG,
// comme une capture en direct. Rien n'est envoyé ici : l'enregistrement reste un clic explicite.

export const TAILLE_MAX_PHOTO_OCTETS = 20 * 1024 * 1024;
const COTE_MAX = 1024;

/** Message de refus, ou null si le fichier peut être utilisé comme photo. */
export function refusFichierPhoto(fichier: { type: string; size: number; name?: string }): string | null {
  const type = (fichier.type || "").toLowerCase();
  const nom = (fichier.name || "").toLowerCase();
  const image = type.startsWith("image/") || (!type && /\.(jpe?g|png|webp|heic|heif)$/.test(nom));
  if (!image) return "Ce fichier n’est pas une photo. Choisissez une image (JPG, PNG…).";
  if (fichier.size <= 0) return "Cette photo est vide. Choisissez-en une autre.";
  if (fichier.size > TAILLE_MAX_PHOTO_OCTETS) return "Cette photo est trop lourde (20 Mo maximum). Choisissez-en une autre.";
  return null;
}

/** Réduit la photo choisie (1024 px au plus) et la convertit en JPEG ; lève si le navigateur ne peut pas la lire. */
export async function jpegDepuisFichier(fichier: File): Promise<{ dataUrl: string; fichier: File }> {
  const url = URL.createObjectURL(fichier);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Image illisible"));
      img.src = url;
    });
    const largeur = image.naturalWidth, hauteur = image.naturalHeight;
    if (!largeur || !hauteur) throw new Error("Image illisible");
    const echelle = Math.min(1, COTE_MAX / Math.max(largeur, hauteur));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(largeur * echelle);
    canvas.height = Math.round(hauteur * echelle);
    const contexte = canvas.getContext("2d");
    if (!contexte) throw new Error("Conversion indisponible");
    contexte.drawImage(image, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    if (!dataUrl.startsWith("data:image/jpeg")) throw new Error("Conversion indisponible");
    const binaire = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
    const octets = new Uint8Array(binaire.length);
    for (let i = 0; i < binaire.length; i += 1) octets[i] = binaire.charCodeAt(i);
    return { dataUrl, fichier: new File([octets], "photo-identite.jpg", { type: "image/jpeg" }) };
  } finally {
    URL.revokeObjectURL(url);
  }
}
