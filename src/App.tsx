import { useEffect, useState } from "react";

import { AboutPage } from "@/components/ui/AboutPage";
import { NotFoundPage } from "@/components/ui/NotFoundPage";
import { APP_NAME, APP_SUBTITLE } from "@/deskspace/brand";
import { DeskSpaceApp } from "@/deskspace/DeskSpaceApp";

type RouteKind = "studio" | "about" | "not_found";

function resolveRoute(): RouteKind {
  if (typeof window === "undefined") return "studio";
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/" || path === "/index.html") return "studio";
  if (path === "/about") return "about";
  return "not_found";
}

export default function App() {
  const [route, setRoute] = useState<RouteKind>(resolveRoute);

  useEffect(() => {
    const onPopState = () => setRoute(resolveRoute());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.title =
      route === "not_found"
        ? `404 Page Not Found — ${APP_NAME}`
        : route === "about"
          ? `About — ${APP_NAME} (${APP_SUBTITLE})`
          : `${APP_NAME} — ${APP_SUBTITLE}`;
  }, [route]);

  const navigateHome = () => {
    if (typeof window !== "undefined" && window.location.pathname !== "/") {
      window.history.pushState({}, "", "/");
    }
    setRoute("studio");
  };

  if (route === "about") {
    return (
      <div className="min-h-dvh bg-[#07090d] text-[#edf1f5]">
        <AboutPage onOpenStudio={navigateHome} />
      </div>
    );
  }

  if (route === "not_found") {
    return (
      <div className="flex min-h-dvh flex-col bg-[#07090d] text-[#edf1f5]">
        <NotFoundPage
          pathname={typeof window !== "undefined" ? window.location.pathname : "/unknown"}
          onGoHome={navigateHome}
          onOpenStudio={navigateHome}
        />
      </div>
    );
  }

  return <DeskSpaceApp />;
}
