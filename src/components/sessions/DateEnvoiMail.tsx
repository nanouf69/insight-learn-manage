import { dateHeureEnvoi } from '@/lib/factureEnvois';

export function DateEnvoiMail({ date }: { date: string | null }) {
  if (!date || !Number.isFinite(Date.parse(date))) return null;
  return <span className="text-xs text-muted-foreground"> · Envoyé le {dateHeureEnvoi(date)}</span>;
}