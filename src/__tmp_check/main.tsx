import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import { loadQualiopi, type QualiopiEtat, type QualiopiPreuve } from "@/lib/qualiopi/data";
import { PreparationAuditDiscours } from "@/components/qualiopi/PreparationAuditDiscours";

function App() {
  const [data, setData] = useState<{ etats: Record<number, QualiopiEtat>; preuves: QualiopiPreuve[] } | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    loadQualiopi().then(setData).catch((e) => setErr(String(e?.message || e)));
  }, []);

  const preuvesParIndicateur = useMemo(() => {
    const map: Record<number, QualiopiPreuve[]> = {};
    for (const p of data?.preuves || []) for (const n of p.indicateurs) (map[n] ||= []).push(p);
    return map;
  }, [data]);

  if (err) return <div className="p-4 font-mono text-red-700">ERREUR : {err}</div>;
  if (!data) return <div className="p-4">Chargement…</div>;
  return (
    <>
      <Toaster />
      <div id="compteur" className="p-2 font-mono">PREUVES={data.preuves.length} LIENS={Object.keys(preuvesParIndicateur).length} I17={(preuvesParIndicateur[17] || []).length}</div>
      <div className="p-4 max-w-6xl mx-auto">
        <PreparationAuditDiscours etats={data.etats} preuvesParIndicateur={preuvesParIndicateur} />
      </div>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
