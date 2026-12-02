import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { savePublicFormDocument } from "@/lib/savePublicFormDocument";
import { assurerSessionFraiche } from "@/lib/sessionExpiree";
import { bounded } from "@/lib/sessionRpc";
import { enregistrerFormulaireMonte, donneesBrouillon, META_BROUILLON, confirmerParRelecture, depsBrouillonsNavigateur } from "@/lib/brouillonsFormulaires";
import { signatureDocumentValide, MESSAGE_SIGNATURE_OBLIGATOIRE } from '@/lib/signatureDocumentObligatoire';
import { toast } from 'sonner';

type SaveStatus = "idle" | "saving" | "saved" | "error";

interface UseAutoSaveParams {
  apprenantId: string;
  typeDocument: string;
  titre: string;
  moduleId?: number;
  /** Interval in ms for periodic save (default 30000 = 30s) */
  interval?: number;
  /** Whether auto-save is enabled */
  enabled?: boolean;
}

interface UseAutoSaveReturn {
  status: SaveStatus;
  lastSavedAt: Date | null;
  triggerSave: (data: Record<string, any>) => Promise<boolean>;
  /** Call this on every field change to queue a debounced save */
  queueSave: (data: Record<string, any>) => void;
  StatusIndicator: () => JSX.Element | null;
}

const MAX_RETRIES = 3;
const RETRY_DELAY = 2000;

async function saveWithRetry(
  params: {
    apprenantId: string;
    typeDocument: string;
    titre: string;
    donnees: Record<string, any>;
    moduleId?: number;
  },
  retries = MAX_RETRIES
): Promise<boolean> {
  await assurerSessionFraiche();
  const { data: { user } } = await bounded(supabase.auth.getUser());
  if (!user) {
    console.warn("[AutoSave] No authenticated user, fallback to backend save-public-form");
    const backendSaved = await savePublicFormDocument({
      apprenantId: params.apprenantId,
      typeDocument: params.typeDocument,
      titre: params.titre,
      donnees: { ...params.donnees, module_id: params.moduleId || null },
    });

    if (backendSaved) {
      return true;
    }

    // Last-resort fallback to localStorage
    try {
      localStorage.setItem(
        `autosave_${params.apprenantId}_${params.typeDocument}`,
        JSON.stringify({ ...params.donnees, _savedAt: new Date().toISOString() })
      );
      console.log(`[AutoSave] Saved to localStorage fallback: ${params.typeDocument}`);
      return false; // Local copy is not a server acknowledgement.
    } catch {
      return false;
    }
  }

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await assurerSessionFraiche();
      const { data: current } = await bounded(supabase.auth.getUser());
      if (current.user?.id !== user.id) return false;
      // BUG #4 FIX: single UPSERT instead of SELECT + INSERT/UPDATE
      // Avoids race condition where 2 parallel saves both see "no draft" and both INSERT
      const { error } = await bounded(supabase
        .from("apprenant_documents_completes" as any)
        .upsert({
          apprenant_id: params.apprenantId,
          user_id: user.id,
          type_document: params.typeDocument,
          titre: params.titre,
          donnees: params.donnees,
          module_id: params.moduleId || null,
          updated_at: new Date().toISOString(),
        } as any, { onConflict: "apprenant_id,type_document,titre" }));

      if (error) {
        console.error(`[AutoSave] Attempt ${attempt}/${retries} failed:`, error);
        if (attempt < retries) {
          await new Promise(r => setTimeout(r, RETRY_DELAY));
          continue;
        }

        const fallbackSaved = await savePublicFormDocument({
          apprenantId: params.apprenantId,
          typeDocument: params.typeDocument,
          titre: params.titre,
          donnees: { ...params.donnees, module_id: params.moduleId || null },
        });

        return fallbackSaved;
      }

      // Also save to localStorage as backup
      try {
        localStorage.setItem(
          `autosave_${params.apprenantId}_${params.typeDocument}`,
          JSON.stringify({ ...params.donnees, _savedAt: new Date().toISOString() })
        );
      } catch {}

      console.log(`[AutoSave] ✅ Saved ${params.typeDocument} (attempt ${attempt})`);
      return true;
    } catch (err) {
      console.error(`[AutoSave] Attempt ${attempt}/${retries} exception:`, err);
      // Unknown outcome: retain the pending draft instead of overlapping a timed-out write.
      if (err instanceof Error && /Délai réseau/.test(err.message)) return false;
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, RETRY_DELAY));
      }
    }
  }
  return false;
}

export function loadSavedDraft(apprenantId: string, typeDocument: string): Record<string, any> | null {
  try {
    const pending = JSON.parse(localStorage.getItem(`autosave_pending_${apprenantId}_${typeDocument}`) ?? 'null');
    if (pending?._pending) return { ...donneesBrouillon(pending), _pending: true };
    const raw = localStorage.getItem(`autosave_${apprenantId}_${typeDocument}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      console.log(`[AutoSave] Loaded draft from localStorage: ${typeDocument}`);
      return parsed;
    }
  } catch {}
  return null;
}

/** Load draft from Supabase first, fallback to localStorage */
export async function loadDraftFromSupabase(
  apprenantId: string,
  typeDocument: string
): Promise<Record<string, any> | null> {
  if (!apprenantId) return null;
  const pending = loadSavedDraft(apprenantId, typeDocument);
  if (pending?._pending) return pending;

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data, error } = await supabase
        .from("apprenant_documents_completes" as any)
        .select("donnees")
        .eq("apprenant_id", apprenantId)
        .eq("type_document", typeDocument)
        .order("updated_at", { ascending: false })
        .limit(1);

      if (!error && data && (data as any[]).length > 0) {
        const donnees = (data as any[])[0].donnees;
        if (donnees && typeof donnees === "object") {
          console.log(`[AutoSave] ✅ Loaded draft from Supabase: ${typeDocument}`);
          // Also update localStorage as cache
          try {
            localStorage.setItem(
              `autosave_${apprenantId}_${typeDocument}`,
              JSON.stringify({ ...donnees, _savedAt: new Date().toISOString() })
            );
          } catch {}
          return donnees as Record<string, any>;
        }
      }
    }
  } catch (err) {
    console.warn(`[AutoSave] Supabase load failed for ${typeDocument}:`, err);
  }

  // Fallback to localStorage
  return loadSavedDraft(apprenantId, typeDocument);
}

/** React hook to load a draft on mount from Supabase, then localStorage */
export function useLoadDraft(
  apprenantId: string,
  typeDocument: string,
  onLoaded: (data: Record<string, any>) => void,
  enabled = true
) {
  const loadedRef = useRef<string | null>(null);

  useEffect(() => {
    const identity = `${apprenantId}:${typeDocument}`;
    if (!enabled || !apprenantId || loadedRef.current === identity) return;
    loadedRef.current = identity;
    let cancelled = false;

    loadDraftFromSupabase(apprenantId, typeDocument).then((draft) => {
      if (draft && !cancelled) {
        console.log(`[AutoSave] Restoring draft for ${typeDocument}:`, Object.keys(draft).length, "keys");
        onLoaded(draft);
      }
    });
    return () => { cancelled = true; loadedRef.current = null; };
  }, [apprenantId, typeDocument, enabled]);
}

export function useAutoSave({
  apprenantId,
  typeDocument,
  titre,
  moduleId,
  interval = 30000,
  enabled = true,
}: UseAutoSaveParams): UseAutoSaveReturn {
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const pendingDataRef = useRef<Record<string, any> | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isSavingRef = useRef(false);
  const finalizedRef = useRef(false);
  const identityRef = useRef(`${apprenantId}:${typeDocument}`);
  identityRef.current = `${apprenantId}:${typeDocument}`;
  useEffect(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    pendingDataRef.current = null;
    finalizedRef.current = false;
    setStatus('idle'); setLastSavedAt(null);
    const draft = loadSavedDraft(apprenantId, typeDocument);
    if (draft?._pending) pendingDataRef.current = draft;
  }, [apprenantId, typeDocument]);

  const triggerSave = useCallback(async (data: Record<string, any>): Promise<boolean> => {
    if (!apprenantId || !enabled) return false;
    const isFinal = data?._status === "completed";
    if (!await signatureDocumentValide(typeDocument, data, isFinal)) { toast.error(MESSAGE_SIGNATURE_OBLIGATOIRE); return false; }
    const identity = `${apprenantId}:${typeDocument}`;
    // After a final validation, drafts can never be sent again for this document.
    if (finalizedRef.current && !isFinal) return false;
    if (isFinal) {
      finalizedRef.current = true;
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      pendingDataRef.current = null;
      // Wait for an in-flight draft instead of queuing the validation behind a false failure.
      while (isSavingRef.current) await new Promise((r) => setTimeout(r, 50));
      // The learner/document may have changed while waiting: never write under another identity.
      if (identityRef.current !== identity) return false;
    } else if (isSavingRef.current) {
      pendingDataRef.current = data;
      try { localStorage.setItem(`autosave_pending_${apprenantId}_${typeDocument}`, JSON.stringify({ ...data, _pending: true, [META_BROUILLON]: { titre, moduleId: moduleId ?? null } })); } catch { /* unload guard retains memory */ }
      return false;
    }

    isSavingRef.current = true;
    setStatus("saving");

    const success = await saveWithRetry({
      apprenantId,
      typeDocument,
      titre,
      donnees: data,
      moduleId,
    }).catch(() => false);
    if (identityRef.current !== identity) { isSavingRef.current = false; return false; }

    if (success) {
      setStatus("saved");
      setLastSavedAt(new Date());
      if (isFinal) {
        // Replace any older on-disk draft so a reload restores the validated version.
        const saved = JSON.stringify({ ...data, _pending: false });
        try { localStorage.setItem(`autosave_pending_${apprenantId}_${typeDocument}`, saved); localStorage.setItem(`autosave_${apprenantId}_${typeDocument}`, saved); } catch { /* server confirmed */ }
      }
      if (pendingDataRef.current === data) {
        pendingDataRef.current = null;
        try { localStorage.setItem(`autosave_pending_${apprenantId}_${typeDocument}`, JSON.stringify({ ...data, _pending: false })); } catch { /* server confirmed */ }
      }
      // Reset status after 3s
      setTimeout(() => setStatus(prev => prev === "saved" ? "idle" : prev), 3000);
    } else {
      setStatus("error");
      // A failed validation stays pending so periodic retries resend the validated version only.
      if (isFinal) {
        pendingDataRef.current = data;
        try { localStorage.setItem(`autosave_pending_${apprenantId}_${typeDocument}`, JSON.stringify({ ...data, _pending: true, [META_BROUILLON]: { titre, moduleId: moduleId ?? null } })); } catch { /* memory retry */ }
      }
      // Reset error after 5s
      setTimeout(() => setStatus(prev => prev === "error" ? "idle" : prev), 5000);
    }

    isSavingRef.current = false;
    if (success && pendingDataRef.current && pendingDataRef.current !== data) {
      setStatus('saving');
      debounceTimerRef.current = setTimeout(() => { if (pendingDataRef.current) void triggerSave(pendingDataRef.current); }, 0);
    }
    return success && !pendingDataRef.current;
  }, [apprenantId, typeDocument, titre, moduleId, enabled]);

  const queueSave = useCallback((data: Record<string, any>) => {
    if (finalizedRef.current) return;
    pendingDataRef.current = data;
    try { localStorage.setItem(`autosave_pending_${apprenantId}_${typeDocument}`, JSON.stringify({ ...data, _pending: true, [META_BROUILLON]: { titre, moduleId: moduleId ?? null } })); } catch { /* memory guarded on unload */ }
    try { localStorage.setItem(`autosave_${apprenantId}_${typeDocument}`, JSON.stringify({ ...data, _pending: true })); } catch { /* keep memory */ }
    // Debounce: save 2s after last change
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      if (pendingDataRef.current) {
        triggerSave(pendingDataRef.current);
      }
    }, 2000);
  }, [triggerSave, apprenantId, typeDocument, titre, moduleId]);

  // Periodic save every 30s
  useEffect(() => {
    if (!enabled || !apprenantId) return;
    intervalRef.current = setInterval(() => {
      if (pendingDataRef.current && !isSavingRef.current) {
        console.log(`[AutoSave] Periodic save triggered for ${typeDocument}`);
        triggerSave(pendingDataRef.current);
      }
    }, interval);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [enabled, apprenantId, interval, triggerSave, typeDocument]);

  // Barrière de déconnexion : envoie la saisie en mémoire de ce formulaire affiché.
  useEffect(() => {
    if (!enabled || !apprenantId) return;
    return enregistrerFormulaireMonte({
      apprenantId, typeDocument,
      flush: async () => {
        for (let i = 0; i < 600 && isSavingRef.current; i++) await new Promise((r) => setTimeout(r, 50));
        if (isSavingRef.current) return false;
        const data = pendingDataRef.current;
        if (!data) return true;
        if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
        if (!(await triggerSave(data))) return false;
        // Saisie modifiée pendant l'envoi : non confirmée tant qu'elle n'est pas elle-même envoyée.
        if (pendingDataRef.current) return false;
        return confirmerParRelecture(depsBrouillonsNavigateur().relire, { apprenantId, typeDocument, titre }, donneesBrouillon(data));
      },
    });
  }, [enabled, apprenantId, typeDocument, titre, triggerSave]);

  // beforeunload protection
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (pendingDataRef.current || isSavingRef.current) {
        e.preventDefault();
        e.returnValue = "Des données n'ont pas encore été sauvegardées. Voulez-vous vraiment quitter ?";
        // Last-ditch localStorage save
        if (pendingDataRef.current && apprenantId) {
          try {
            localStorage.setItem(
              `autosave_${apprenantId}_${typeDocument}`,
              JSON.stringify({ ...pendingDataRef.current, _pending: true, _savedAt: new Date().toISOString() })
            );
          } catch {}
        }
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [apprenantId, typeDocument]);

  // Cleanup
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  const StatusIndicator = useCallback(() => {
    if (status === "idle") return null;
    if (status === "saving") {
      return (
        <div className="flex items-center gap-2 text-xs text-muted-foreground animate-pulse">
          <div className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
          Sauvegarde en cours...
        </div>
      );
    }
    if (status === "saved") {
      return (
        <div className="flex items-center gap-2 text-xs text-emerald-600">
          <div className="w-2 h-2 rounded-full bg-emerald-500" />
          ✅ Sauvegardé {lastSavedAt ? `à ${lastSavedAt.toLocaleTimeString("fr-FR")}` : ""}
        </div>
      );
    }
    if (status === "error") {
      return (
        <div className="flex items-center gap-2 text-xs text-destructive">
          <div className="w-2 h-2 rounded-full bg-destructive animate-pulse" />
          ⚠️ Erreur de sauvegarde – Réessai en cours...
        </div>
      );
    }
    return null;
  }, [status, lastSavedAt]);

  return { status, lastSavedAt, triggerSave, queueSave, StatusIndicator };
}
