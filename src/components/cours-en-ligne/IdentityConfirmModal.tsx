import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, ImageUp, Loader2, RotateCcw, X, ShieldCheck, LogOut, UserCheck, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { uploadInscriptionDocument } from "@/lib/documentUpload";
import { jpegDepuisFichier, refusFichierPhoto } from "@/lib/photoDepuisFichier";

interface IdentityConfirmModalProps {
  show: boolean;
  apprenantId?: string;
  prenom: string;
  nom: string;
  civilite?: "M." | "Mme" | null;
  onConfirm: () => void;
  onDeny: () => Promise<{ ok: boolean; synchronisationEnAttente?: boolean; detail?: string }>;
}

/**
 * Modal de confirmation d'identité affichée à CHAQUE connexion
 * sur la plateforme de cours (présentiel ET e-learning).
 * L'apprenant doit valider qu'il est bien la personne attendue,
 * sinon il est déconnecté. Format compact et lisible.
 */
export function IdentityConfirmModal(props: IdentityConfirmModalProps) {
  // Le démontage libère la caméra et toute photo locale à la fermeture/changement de compte.
  return props.show ? <IdentityConfirmation key={props.apprenantId ?? "sans-dossier"} {...props} /> : null;
}

function IdentityConfirmation({
  show,
  apprenantId,
  prenom,
  nom,
  civilite,
  onConfirm,
  onDeny,
}: IdentityConfirmModalProps) {
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [loadingPhoto, setLoadingPhoto] = useState(true);
  const [storedPhotoLoaded, setStoredPhotoLoaded] = useState(false);
  const [livePhoto, setLivePhoto] = useState<string | null>(null);
  const [livePhotoFile, setLivePhotoFile] = useState<File | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraPending, setCameraPending] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [photoSaved, setPhotoSaved] = useState(false);
  const [photoReadError, setPhotoReadError] = useState<string | null>(null);
  // Photo CRM réellement absente (lecture réussie, aucune photo valide) ≠ erreur de lecture.
  const [photoAbsente, setPhotoAbsente] = useState(false);
  const [tentativeLecture, setTentativeLecture] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const actionEnCours = useRef(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fichierRef = useRef<HTMLInputElement | null>(null);
  const [lectureFichier, setLectureFichier] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraRequest = useRef(0);
  const captureOperation = useRef<string | null>(null);
  const saveRequest = useRef(0);
  const photoUrl = photoUrls[photoIndex] ?? null;
  const displayedPhoto = livePhoto ?? photoUrl;

  function stopCamera() {
    cameraRequest.current += 1;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }

  function closeCamera() {
    stopCamera();
    setCameraOpen(false);
    setCameraPending(false);
    setVideoReady(false);
  }

  useEffect(() => () => {
    saveRequest.current += 1;
    stopCamera();
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!cameraOpen || !video || !streamRef.current) return;
    const request = cameraRequest.current;
    video.srcObject = streamRef.current;
    void video.play().catch(() => {
      if (request !== cameraRequest.current) return;
      closeCamera();
      setCameraError("L’aperçu de la caméra ne peut pas démarrer. Réessayez, ou utilisez « Non, me déconnecter ».");
    });
  }, [cameraOpen]);

  useEffect(() => {
    setStoredPhotoLoaded(false);
  }, [photoUrl]);

  async function openCamera() {
    if (loadingPhoto || cameraPending || cameraOpen || savingPhoto) return;
    setCameraError(null);
    setSaveError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("La caméra n’est pas disponible sur ce navigateur ou appareil. Vous pouvez réessayer ou vous déconnecter.");
      return;
    }
    stopCamera();
    const request = cameraRequest.current;
    setCameraPending(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "user" } },
      });
      if (request !== cameraRequest.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      setVideoReady(false);
      setCameraOpen(true);
    } catch (error) {
      if (request !== cameraRequest.current) return;
      const name = error instanceof Error ? error.name : "";
      setCameraError(
        name === "NotAllowedError" || name === "SecurityError"
          ? "L’accès à la caméra a été refusé. Autorisez-la dans votre navigateur puis réessayez. Vous pouvez réessayer ou vous déconnecter."
          : name === "NotFoundError" || name === "OverconstrainedError"
            ? "Aucune caméra disponible n’a été trouvée. Vous pouvez réessayer ou vous déconnecter."
            : "Impossible d’ouvrir la caméra. Elle est peut-être utilisée par une autre application. Vous pouvez réessayer ou vous déconnecter.",
      );
    } finally {
      if (request === cameraRequest.current) setCameraPending(false);
    }
  }

  function takePhoto() {
    const video = videoRef.current;
    if (!video || !videoReady || !video.videoWidth || !video.videoHeight) return;
    try {
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1024 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Capture indisponible");
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      // La capture reste locale jusqu'au clic explicite sur « Enregistrer la photo ».
      const captured = canvas.toDataURL("image/jpeg", 0.85);
      if (!captured.startsWith("data:image/jpeg")) throw new Error("Capture indisponible");
      setLivePhoto(captured);
      setLivePhotoFile(fichierJpegDepuisDataUrl(captured));
      captureOperation.current = crypto.randomUUID();
      setPhotoSaved(false);
      setSaveError(null);
      closeCamera();
    } catch {
      closeCamera();
      setCameraError("La photo n’a pas pu être prise. Réessayez, ou utilisez « Non, me déconnecter ».");
    }
  }

  // Photo choisie dans le téléphone : même suite que la capture (aperçu local, puis « Enregistrer la photo »).
  async function choisirFichier(fichier: File | undefined) {
    if (!fichier || lectureFichier || savingPhoto || loggingOut) return;
    setCameraError(null);
    setSaveError(null);
    const refus = refusFichierPhoto(fichier);
    if (refus) { setCameraError(refus); return; }
    closeCamera();
    setLectureFichier(true);
    try {
      const photo = await jpegDepuisFichier(fichier);
      setLivePhoto(photo.dataUrl);
      setLivePhotoFile(photo.fichier);
      captureOperation.current = crypto.randomUUID();
      setPhotoSaved(false);
    } catch {
      setCameraError("Cette photo ne peut pas être lue sur cet appareil. Choisissez-en une autre ou prenez une photo en direct.");
    } finally {
      setLectureFichier(false);
    }
  }

  async function saveLivePhoto() {
    const file = livePhotoFile;
    if (!file || savingPhoto || photoSaved) return;
    if (!apprenantId) {
      setSaveError("Le dossier n’est pas disponible : la photo ne peut pas être enregistrée. Vous pouvez vous déconnecter.");
      return;
    }

    const operationId = captureOperation.current ?? crypto.randomUUID();
    captureOperation.current = operationId;
    const request = ++saveRequest.current;
    setSavingPhoto(true);
    setSaveError(null);
    setCameraError(null);

    try {
      const form = new FormData();
      form.set("file", file);
      form.set("apprenant_id", apprenantId);
      form.set("titre", "Photo d'identité");
      form.set("type_document", "photo_identite");
      const confirmation = await uploadInscriptionDocument(form, operationId);
      if (request !== saveRequest.current) return;

      setPhotoSaved(true);
      setLivePhotoFile(null);
      captureOperation.current = null;

      // Aucune URL publique : le nouveau fichier privé reste affiché localement,
      // et son lien signé sera aussi disponible immédiatement si sa signature aboutit.
      const storagePath = typeof confirmation?.storagePath === "string" ? confirmation.storagePath : "";
      if (storagePath) {
        try {
          const { data, error } = await supabase.storage
            .from("documents-inscription")
            .createSignedUrl(storagePath, 600);
          if (request === saveRequest.current && !error && data?.signedUrl) {
            setPhotoUrls((current) => [data.signedUrl, ...current.filter((url) => url !== data.signedUrl)]);
            setPhotoIndex(0);
          }
        } catch {
          // La photo est déjà enregistrée : l'aperçu local reste affiché.
        }
      }
    } catch (error) {
      if (request !== saveRequest.current) return;
      const detail = error instanceof Error && error.message
        ? error.message
        : "L’enregistrement a été interrompu.";
      setSaveError(`${detail} La capture reste disponible pour réessayer. Vous pouvez réessayer ou vous déconnecter.`);
    } finally {
      if (request === saveRequest.current) setSavingPhoto(false);
    }
  }

  function finish(callback: () => void) {
    actionEnCours.current = true;
    saveRequest.current += 1;
    captureOperation.current = null;
    closeCamera();
    setLivePhoto(null);
    setLivePhotoFile(null);
    setSavingPhoto(false);
    setSaveError(null);
    setPhotoSaved(false);
    callback();
  }

  async function deny() {
    if (actionEnCours.current) return;
    actionEnCours.current = true;
    setLoggingOut(true);
    setLogoutError(null);
    saveRequest.current += 1;
    closeCamera();
    let ok = false;
    let detail: string | undefined;
    try { const r = await onDeny(); ok = r.ok; detail = r.detail; }
    catch (e) { ok = false; detail = e instanceof Error ? e.message : String(e); console.error("[identité] Déconnexion échouée :", e); }
    if (ok) return; // le composant est démonté par la fermeture de session
    actionEnCours.current = false;
    setLoggingOut(false);
    setSavingPhoto(false);
    setLogoutError(`La déconnexion a échoué : votre session est toujours ouverte. Réessayez, ou fermez ce navigateur.${detail ? ` (Détail : ${detail})` : ""}`);
  }

  useEffect(() => {
    // Réinitialisation à chaque changement de compte ou fermeture
    setPhotoUrls([]);
    setPhotoIndex(0);
    setStoredPhotoLoaded(false);
    setPhotoReadError(null);
    setPhotoAbsente(false);
    setLoadingPhoto(true);
    if (!show || !apprenantId) {
      setLoadingPhoto(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from("documents_inscription")
          .select("url, nom_fichier, statut")
          .eq("apprenant_id", apprenantId)
          .eq("type_document", "photo_identite")
          .order("created_at", { ascending: false })
          .limit(10);
        if (cancelled) return;
        if (error) {
          console.error("[IdentityConfirmModal] photo fetch error:", error);
          setPhotoReadError("Votre photo d’identité n’a pas pu être chargée (problème de connexion). Réessayez.");
          return;
        }
        const rows = (data || []).filter((d: any) => {
          const statut = String(d?.statut ?? "").toLowerCase();
          if (statut !== "valid" && statut !== "recu") return false;
          const url = String(d?.url ?? "");
          if (!url) return false;
          const isPdf =
            String(d?.nom_fichier ?? "").toLowerCase().endsWith(".pdf") ||
            url.split("?")[0].toLowerCase().endsWith(".pdf");
          return !isPdf;
        });
        if (rows.length === 0) {
          setPhotoAbsente(true);
          return;
        }
        const signed: string[] = [];
        for (const row of rows) {
          const path = extraireCheminObjet(String(row.url));
          if (!path) continue;
          try {
            const { data: s, error: e } = await supabase.storage
              .from("documents-inscription")
              .createSignedUrl(path, 600);
            if (!e && s?.signedUrl) signed.push(s.signedUrl);
          } catch {
            /* essayer la suivante */
          }
          if (cancelled) return;
        }
        if (cancelled) return;
        if (signed.length === 0) {
          setPhotoReadError("Votre photo d’identité existe mais n’a pas pu être chargée. Réessayez.");
          return;
        }
        setPhotoUrls(signed);
      } catch {
        if (!cancelled) setPhotoReadError("Votre photo d’identité n’a pas pu être chargée (problème de connexion). Réessayez.");
      } finally {
        if (!cancelled) setLoadingPhoto(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [show, apprenantId, tentativeLecture]);

  if (!show) return null;

  const salutation =
    civilite === "M."
      ? "Monsieur"
      : civilite === "Mme"
        ? "Madame"
        : "Monsieur / Madame";

  // Preuve suffisante : photo stockée réellement affichée, ou capture enregistrée avec succès.
  const photoValide = storedPhotoLoaded || photoSaved;
  // Règle : photo CRM affichée OU capture en direct enregistrée au CRM, sinon pas de confirmation.
  // « Non, me déconnecter » reste toujours disponible, indépendamment de la photo.
  const confirmationBloquee = savingPhoto || loggingOut || loadingPhoto || !photoValide;
  const storedPhotosEpuisees = !loadingPhoto && !photoReadError && photoUrls.length > 0 && !photoUrl;
  const erreurLecture = !photoValide && (!!photoReadError || storedPhotosEpuisees);
  const reessayerLecture = () => { if (!loadingPhoto) setTentativeLecture((n) => n + 1); };

  const fullName = `${prenom || ""} ${nom || ""}`.trim();
  const initials = `${(prenom || "").charAt(0)}${(nom || "").charAt(0)}`.toUpperCase();

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-background/90 backdrop-blur-sm p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="identity-confirm-title" className="bg-card border border-border rounded-xl shadow-2xl p-5 sm:p-6 max-w-md w-full max-h-[calc(100dvh-2rem)] overflow-y-auto text-center space-y-4 animate-in fade-in zoom-in-95 duration-300">
        <div className="space-y-1">
          <h2 id="identity-confirm-title" className="text-lg sm:text-xl font-bold text-foreground">
            Confirmation d'identité
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            Merci de confirmer votre identité avant d'accéder à votre formation.
          </p>
        </div>

        {/* Bloc de confirmation identique aux feuilles d'émargement, taille réduite */}
        <div className="border-2 sm:border-4 border-blue-500 bg-blue-50 rounded-lg py-4 px-3 sm:py-5 sm:px-4 shadow-md">
          <div className="flex flex-col items-center gap-3">
            <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-full overflow-hidden border-4 border-blue-500 bg-white flex items-center justify-center shadow-sm">
              {displayedPhoto ? (
                <img
                  key={displayedPhoto}
                  src={displayedPhoto}
                  alt={`Photo de ${fullName}`}
                  className={`h-full w-full object-cover ${!livePhoto && photoUrl && !storedPhotoLoaded ? "hidden" : ""}`}
                  onLoad={() => { if (!livePhoto && photoUrl) setStoredPhotoLoaded(true); }}
                  onError={() => {
                    if (livePhoto) {
                      setLivePhoto(null);
                      setLivePhotoFile(null);
                      captureOperation.current = null;
                      setPhotoSaved(false);
                      setCameraError("La photo ne peut pas être affichée. Réessayez, ou utilisez « Non, me déconnecter ».");
                    } else if (photoUrl) {
                      setStoredPhotoLoaded(false);
                      setPhotoIndex((i) => i + 1);
                    }
                  }}
                />
              ) : null}
              {(!displayedPhoto || (!livePhoto && photoUrl && !storedPhotoLoaded)) && (initials ? (
                <span className="text-2xl sm:text-3xl font-bold text-blue-700">
                  {initials}
                </span>
              ) : (
                <User className="h-10 w-10 text-blue-600" />
              ))}
            </div>
            <ShieldCheck className="h-6 w-6 sm:h-7 sm:w-7 text-blue-600" />
            <p className="text-base sm:text-lg font-bold text-blue-900">
              Êtes-vous bien
            </p>
            <p className="text-lg sm:text-xl font-extrabold text-blue-950 leading-tight">
              {salutation} {fullName} ?
            </p>
          </div>
        </div>

        {loadingPhoto && (
          <p role="status" className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Chargement de votre photo…
          </p>
        )}
        {!loadingPhoto && (
          <div className="space-y-3">
            {cameraOpen ? (
              <>
                <video ref={videoRef} autoPlay muted playsInline aria-label="Aperçu de la caméra" onCanPlay={() => setVideoReady(true)} onError={() => {
                  closeCamera();
                  setCameraError("La caméra ne peut pas afficher d’aperçu. Vous pouvez réessayer ou vous déconnecter.");
                }} className="w-full aspect-[4/3] max-h-56 rounded-lg bg-muted object-cover" />
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={takePhoto} disabled={!videoReady}><Camera className="mr-2 h-4 w-4" />Prendre la photo</Button>
                  <Button variant="outline" onClick={closeCamera}><X className="mr-2 h-4 w-4" />Fermer la caméra</Button>
                </div>
              </>
            ) : (
              <div className="flex flex-wrap justify-center gap-2">
                {livePhotoFile && !photoSaved && (
                  <Button onClick={saveLivePhoto} disabled={savingPhoto || loggingOut}>
                    {savingPhoto && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {savingPhoto ? "Enregistrement…" : "Enregistrer la photo"}
                  </Button>
                )}
                {photoAbsente && !photoSaved && (
                <Button
                  variant="outline"
                  onClick={openCamera}
                  disabled={cameraPending || savingPhoto || loggingOut}
                  // Cadre « faire une photo » : bordure et libellé en rouge, lisibles sur mobile et tablette.
                  className="border-2 border-red-600 text-red-700 font-bold text-base hover:bg-red-50 hover:text-red-800 dark:border-red-400 dark:text-red-300 dark:hover:bg-red-950/40 dark:hover:text-red-200"
                >
                  {livePhotoFile ? <RotateCcw className="mr-2 h-4 w-4" /> : <Camera className="mr-2 h-4 w-4" />}
                  {cameraPending
                    ? "Ouverture de la caméra…"
                    : livePhotoFile
                      ? "Reprendre"
                      : photoUrl || livePhoto
                        ? "Changer la photo"
                        : "Prendre une photo en direct"}
                </Button>
                )}
                {photoAbsente && !photoSaved && (
                  <>
                    <input ref={fichierRef} type="file" accept="image/*" className="hidden" aria-label="Choisir une photo (téléphone ou ordinateur)"
                      onChange={(event) => { const f = event.target.files?.[0]; event.target.value = ""; void choisirFichier(f); }} />
                    <Button
                      variant="outline"
                      onClick={() => fichierRef.current?.click()}
                      disabled={cameraPending || savingPhoto || loggingOut || lectureFichier}
                      className="border-2 border-red-600 text-red-700 font-bold text-base hover:bg-red-50 hover:text-red-800 dark:border-red-400 dark:text-red-300 dark:hover:bg-red-950/40 dark:hover:text-red-200"
                    >
                      {lectureFichier ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImageUp className="mr-2 h-4 w-4" />}
                      {lectureFichier ? "Lecture de la photo…" : "Choisir une photo (téléphone ou ordinateur)"}
                    </Button>
                  </>
                )}
                {cameraPending && <Button variant="outline" onClick={closeCamera}>Annuler</Button>}
              </div>
            )}
            {photoSaved && (
              <p role="status" className="flex items-center justify-center gap-2 text-sm font-medium text-primary">
                <CheckCircle2 className="h-4 w-4" /> Photo enregistrée
              </p>
            )}
            {!photoValide && !erreurLecture && photoAbsente && (
              <p className="text-sm text-muted-foreground">
                {livePhotoFile
                  ? "Enregistrez la photo pour pouvoir confirmer votre identité."
                  : "Aucune photo d’identité dans votre dossier : prenez une photo en direct ou choisissez-en une dans votre téléphone ou votre ordinateur, puis enregistrez-la pour confirmer."}
              </p>
            )}
            {erreurLecture && (
              <div role="alert" className="space-y-2">
                <p className="text-sm text-destructive">
                  {photoReadError ?? "Votre photo d’identité existe mais n’a pas pu être affichée (lien expiré ou connexion). Réessayez."}
                </p>
                <Button variant="outline" size="sm" onClick={reessayerLecture} disabled={loadingPhoto || loggingOut}>
                  <RotateCcw className="mr-2 h-4 w-4" />Réessayer le chargement
                </Button>
              </div>
            )}
            {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
            {cameraError && <p role="alert" className="text-sm text-destructive">{cameraError}</p>}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <Button
            variant="outline"
            size="default"
            onClick={() => void deny()}
            disabled={loggingOut}
            aria-busy={loggingOut}
            className="flex-1 font-semibold py-4 sm:py-5"
          >
            {loggingOut ? <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 mr-2 animate-spin" /> : <LogOut className="w-4 h-4 sm:w-5 sm:h-5 mr-2" />}
            {loggingOut ? "Déconnexion…" : "Non, me déconnecter"}
          </Button>
          <Button
            size="default"
            onClick={() => { if (!confirmationBloquee && !actionEnCours.current) finish(onConfirm); }}
            disabled={confirmationBloquee}
            className="flex-1 font-semibold py-4 sm:py-5"
          >
            <UserCheck className="w-4 h-4 sm:w-5 sm:h-5 mr-2" />
            Oui, c'est bien moi
          </Button>
        </div>

        {logoutError && <p role="alert" className="text-sm text-destructive">{logoutError}</p>}

        <p className="text-xs text-muted-foreground">
          Cette vérification est obligatoire pour des raisons de sécurité et de conformité Qualiopi.
        </p>
      </div>
    </div>
  );
}

function fichierJpegDepuisDataUrl(dataUrl: string): File {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new File([bytes], "photo-identite.jpg", { type: "image/jpeg" });
}

/** Chemin d'objet dans documents-inscription (chemin brut ou ancienne URL HTTP). */
function extraireCheminObjet(valeur: string): string | null {
  const v = valeur.trim();
  if (!v) return null;
  if (!/^https?:\/\//i.test(v)) return v.replace(/^\/+/, "").replace(/^documents-inscription\//, "");
  const marqueur = "/documents-inscription/";
  const idx = v.indexOf(marqueur);
  if (idx < 0) return null;
  const chemin = v.slice(idx + marqueur.length).split("?")[0];
  try {
    return decodeURIComponent(chemin) || null;
  } catch {
    return chemin || null;
  }
}

export default IdentityConfirmModal;
