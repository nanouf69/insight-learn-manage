import { useEffect, useState } from "react";

interface AssetDate { url: string; created_at: string }
const assets = import.meta.glob<AssetDate>("/src/assets/**/*.asset.json", { eager: true, import: "default" });
const datesAssets = new Map(Object.values(assets).map((asset) => [asset.url, asset.created_at]));

export function dateFichierValide(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

export function dateVersionSupport(url: string): string | null {
  return dateFichierValide(datesAssets.get(url.split(/[?#]/)[0]));
}

interface Props {
  url: string;
  className?: string;
}

/**
 * Asset versions use their recorded integration date, not a deployment date.
 * Other files use a successful non-HTML Last-Modified response; unknown stays unknown.
 */
export default function FileLastModified({ url, className }: Props) {
  const [date, setDate] = useState<string | null>(() => dateVersionSupport(url));
  const integration = dateVersionSupport(url);

  useEffect(() => {
    let cancelled = false;
    setDate(integration);
    if (integration) return;
    (async () => {
      try {
        const res = await fetch(url, { method: "HEAD" });
        if (!res.ok || res.headers.get("content-type")?.includes("text/html")) return;
        const raw = res.headers.get("last-modified");
        if (!raw || cancelled) return;
        setDate(dateFichierValide(raw));
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url, integration]);

  return (
    <span className={className ?? "text-xs text-muted-foreground"} title={integration ? "Date enregistrée d’intégration de cette version du support, distincte de la date de rédaction du document." : undefined}>
      {date ? <>{integration ? "Dernière version intégrée le " : "Dernière modification le "}<time dateTime={date}>{new Date(date).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}</time></> : "Date de dernière modification indisponible"}
    </span>
  );
}
