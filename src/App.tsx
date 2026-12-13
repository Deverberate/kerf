import { useEffect, useState } from "react";

import { NotFoundPage } from "@/components/ui/NotFoundPage";
import { APP_NAME, APP_SUBTITLE } from "@/deskspace/brand";
import { DeskSpaceApp } from "@/deskspace/DeskSpaceApp";

export default function App() {
  const [notFound, setNotFound] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const path = window.location.pathname;
    return path !== "/" && path !== "/index.html";
  });

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.title = notFound
      ? `404 Page Not Found — ${APP_NAME}`
      : `${APP_NAME} — ${APP_SUBTITLE}`;
  }, [notFound]);

  const navigateHome = () => {
    if (typeof window !== "undefined" && window.location.pathname !== "/") {
      window.history.replaceState({}, "", "/");
    }
    setNotFound(false);
  };

  if (notFound) {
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
