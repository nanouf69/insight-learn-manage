import { createRoot } from "react-dom/client";
import { PaiementsPersonnelsTab } from "@/components/comptabilite/PaiementsPersonnelsTab";
import "@/index.css";
const root = document.getElementById("root");
if (root) createRoot(root).render(<main className="mx-auto max-w-7xl p-4"><PaiementsPersonnelsTab /></main>);