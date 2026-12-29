/**
 * Logo of the binary in the web app: the sidebar, the setup and the login
 * use it, and `index.html` uses the same file as the favicon. Derived
 * projects replace the files of `src/web/brand/`.
 */
import icon from "../../brand/icon.svg";
import { cn } from "../../lib/utils";

/** Square icon; decorative, because the name is always next to it. */
export function Logo({ className }: { className?: string }) {
  return <img src={icon} alt="" width={32} height={32} className={cn("size-8 shrink-0 rounded-md", className)} />;
}
