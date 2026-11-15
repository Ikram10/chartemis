import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./index.css";
import { SessionProvider } from "./app/session";
import { Gate } from "./app/Gate";
import { Layout } from "./app/Layout";
import { NAV } from "./app/nav";
import { DashboardPage } from "./features/dashboard/DashboardPage";
import { SettingsPage } from "./features/settings/SettingsPage";
import { ComingSoon } from "./features/placeholder/ComingSoon";

const BUILT: Record<string, React.ReactNode> = {
  "/": <DashboardPage />,
  "/settings": <SettingsPage />,
};

const router = createBrowserRouter([
  {
    path: "/",
    element: <Layout />,
    children: [
      ...NAV.map((item) => ({
        ...(item.path === "/" ? { index: true } : { path: item.path.slice(1) }),
        element: BUILT[item.path] ?? <ComingSoon item={item} />,
      })),
      { path: "*", element: <div className="text-moon-500">Page not found.</div> },
    ],
  },
]);

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false } },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <Gate>
          <RouterProvider router={router} />
        </Gate>
      </SessionProvider>
    </QueryClientProvider>
  </StrictMode>,
);
