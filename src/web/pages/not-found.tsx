/** Page shown for an unknown client route (spec 1.0.0-web-mode). */
import { Compass } from "lucide-react";
import { Button } from "../components/ui/button";
import { EmptyState } from "../components/ui/skeleton";
import { navigate } from "../lib/router";

/** Not found. */
export function NotFoundPage() {
  return (
    <EmptyState
      icon={Compass}
      title="This page does not exist"
      description="The address may be old or mistyped."
      action={<Button variant="primary" onClick={() => navigate("/")}>Go to the overview</Button>}
      className="mt-10"
    />
  );
}
