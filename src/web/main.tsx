/**
 * Entry of the embedded web app (spec 1.0.0-web-mode). Mounts the React
 * tree with the motion config (reduced motion follows the system), the
 * tooltip provider and the toast host, and follows system theme changes.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import { TooltipProvider } from "./components/ui/tooltip";
import { ToastHost } from "./components/app/toast";
import { App } from "./app/app";
import { watchSystemTheme } from "./lib/theme";

watchSystemTheme();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={300}>
        <App />
        <ToastHost />
      </TooltipProvider>
    </MotionConfig>
  </StrictMode>,
);
