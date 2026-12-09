import React from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import GrilleNotationConduite from "@/components/sessions/GrilleNotationConduite";
import "@/index.css";

const root = document.getElementById("root");
if (root) createRoot(root).render(<><GrilleNotationConduite apprenantId="a" apprenantNom="ALPHA" apprenantPrenom="Alice" formation="vtc" sessionId="session-9-dec" datePassage="2026-12-09" /><Toaster /></>);