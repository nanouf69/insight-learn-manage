import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

/** One scroll owner: the shared Table's inner wrapper must not trap overflow. */
export function CpfTableViewport({ children }: { children: ReactNode }) {
  const top = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [position, setPosition] = useState(0);
  const [maximum, setMaximum] = useState(0);
  useEffect(() => {
    const viewport = body.current;
    const table = viewport?.querySelector("table");
    if (!viewport || !table) return;
    const measure = () => {
      setWidth(Math.max(0, table.scrollWidth - viewport.clientWidth + (top.current?.clientWidth ?? viewport.clientWidth)));
      setMaximum(Math.max(0, viewport.scrollWidth - viewport.clientWidth));
      setPosition(viewport.scrollLeft);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(viewport); observer.observe(table); if (top.current) observer.observe(top.current); measure();
    return () => observer.disconnect();
  }, []);
  const sync = (source: HTMLDivElement, target: HTMLDivElement | null) => {
    if (target && Math.abs(target.scrollLeft - source.scrollLeft) > 1) target.scrollLeft = source.scrollLeft;
    setPosition(source.scrollLeft);
  };
  const move = (direction: number) => {
    const viewport = body.current;
    if (viewport) viewport.scrollLeft += direction * Math.max(160, viewport.clientWidth * 0.75);
  };
  return <div className="min-w-0 max-w-full" data-cpf-table-viewport>
    <div className="flex min-w-0 items-center gap-2 border bg-background px-2 py-1">
      <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" title="Colonnes précédentes" aria-label="Colonnes précédentes" disabled={position <= 1} onClick={() => move(-1)}><ChevronLeft className="h-4 w-4" /></Button>
      <div ref={top} role="region" aria-label="Défilement horizontal des colonnes" tabIndex={0} className="h-6 min-w-0 flex-1 overflow-x-scroll overflow-y-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onScroll={(e) => sync(e.currentTarget, body.current)}>
        <div className="h-px" style={{ width }} />
      </div>
      <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" title="Colonnes suivantes" aria-label="Colonnes suivantes" disabled={position >= maximum - 1} onClick={() => move(1)}><ChevronRight className="h-4 w-4" /></Button>
    </div>
    <div ref={body} role="region" aria-label="Tableau de contrôle CPF" tabIndex={0} onScroll={(e) => sync(e.currentTarget, top.current)} className="relative max-h-[60dvh] min-w-0 max-w-full overflow-auto overscroll-contain border-x border-b focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&>div]:overflow-visible [&_table]:w-full [&_table]:table-fixed [&_td]:break-words [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10 [&_thead]:bg-background [&_th]:min-w-28 [&_th]:max-w-56 [&_th]:whitespace-normal">
      {children}
    </div>
  </div>;
}