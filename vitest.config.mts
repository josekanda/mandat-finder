import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Miroir de l'alias "@/*" de tsconfig.json
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    env: {
      // Clé factice : évite que l'import de src/lib/stripe.ts échoue au chargement
      // du module pendant les tests (le SDK Stripe exige une clé non vide).
      STRIPE_SECRET_KEY: "sk_test_dummy_for_unit_tests",
    },
  },
});
