/**
 * Frame of the signed-out screens (setup, login and OAuth consent): the
 * binary identity on one side and the form card on the other, stacked on
 * narrow screens (spec 1.0.0-web-mode).
 */
import type { ReactNode } from "react";
import { motion } from "motion/react";
import type { AboutResponse } from "../lib/api";
import { routeTransition } from "../lib/motion";

/** Centered card with the binary title above it. */
export function AuthFrame({ about, title, description, children }: { about: AboutResponse | null; title: string; description: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <motion.div {...routeTransition} className="flex w-full max-w-md flex-col gap-6">
        <div className="flex items-center gap-3">
          <span aria-hidden className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary font-mono text-body font-semibold text-primary-foreground">
            {(about?.title ?? "·").slice(0, 2)}
          </span>
          <div className="flex flex-col leading-tight">
            <span className="text-section font-semibold">{about?.title ?? ""}</span>
            <span className="text-meta text-muted-foreground">{about?.description ?? ""}</span>
          </div>
        </div>
        <section className="flex flex-col gap-5 rounded-lg border border-border bg-card p-6 shadow-raised">
          <div className="flex flex-col gap-1">
            <h1 className="text-title font-semibold">{title}</h1>
            <p className="text-body text-muted-foreground text-pretty">{description}</p>
          </div>
          {children}
        </section>
      </motion.div>
    </div>
  );
}
