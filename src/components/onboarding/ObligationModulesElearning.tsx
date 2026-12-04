import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { OBLIGATION_ELEARNING_TEXTE } from '@/lib/bienvenueObligationElearning';

export const OBLIGATION_ELEARNING_PREFIXE_CONDITIONNEL = 'Si je suis inscrit en formation e-learning ou si j’ai accès à des modules de cours en ligne : ';

/** `conditionnelle` : modalité non vérifiée (lecture impossible) — texte affiché sans présumer que l'élève est concerné ; l'envoi reste bloqué par la vérification. */
export function ObligationModulesElearning({ checked, disabled, onChange, conditionnelle = false }: { checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void; conditionnelle?: boolean }) {
  return (
    <section data-testid={conditionnelle ? "cadre-obligation-elearning-conditionnel" : "cadre-obligation-elearning"} data-conditionnelle={conditionnelle ? "true" : undefined} className={`mb-6 rounded-xl border-2 p-5 ${checked ? "border-green-300 bg-green-50" : "border-red-300 bg-red-50"}`}>
      <h3 className="mb-3 font-semibold text-foreground">Achèvement des modules e-learning {!conditionnelle && <span className="text-destructive">*</span>}</h3>
      <div className="flex items-start gap-3">
        <Checkbox id="obligation-modules-elearning" checked={checked} disabled={disabled} onCheckedChange={(v) => onChange(v === true)} className="mt-1 h-11 w-11 min-h-11 min-w-11 shrink-0 self-start" aria-required={conditionnelle ? undefined : true} />
        <Label htmlFor="obligation-modules-elearning" className="min-w-0 cursor-pointer break-words text-sm leading-relaxed text-foreground">{conditionnelle ? OBLIGATION_ELEARNING_PREFIXE_CONDITIONNEL : ''}{OBLIGATION_ELEARNING_TEXTE}</Label>
      </div>
    </section>
  );
}