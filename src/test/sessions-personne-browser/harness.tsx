import React from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SessionsTab } from "@/components/crm/apprenant-sections/SessionsTab";
import "@/index.css";

// Network reads are intercepted by the browser check; no real account or write.
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><main className="p-6"><SessionsTab apprenant={{ id: "fixture-second", dossier_principal_id: "fixture-root" }} /></main></MemoryRouter>
  </QueryClientProvider>,
);