import * as Sentry from "@sentry/nextjs";

// Next.js appelle register() au démarrage du serveur : c'est ici que Sentry
// s'initialise côté serveur (Node) et côté edge (proxy/middleware).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("../sentry.server.config");
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("../sentry.edge.config");
  }
}

// Remonte à Sentry les erreurs des Server Components, routes API et server actions.
export const onRequestError = Sentry.captureRequestError;
