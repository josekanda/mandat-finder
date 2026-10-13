# Inscription self-service + abonnement — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permettre à n'importe quel courtier immobilier de créer un compte MandatFinder en self-service, de choisir un palier d'abonnement (Starter/Pro), de payer via Stripe avec un essai de 10 jours (carte requise dès l'inscription), et corriger le bug d'isolation multi-tenant qui fait qu'aujourd'hui toutes les agences voient les mêmes données.

**Architecture:** Next.js App Router (Server Actions + Route Handlers) + Supabase (Auth + Postgres avec RLS) + Stripe Checkout (hébergé) pour le paiement, Stripe Webhooks pour synchroniser le statut d'abonnement. Toute résolution de l'agence courante passe par un helper unique (`getCurrentAgenceId`) pour éliminer le pattern bugué `.limit(1).single()`.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Supabase (`@supabase/ssr`, `@supabase/supabase-js`), Stripe Node SDK, Vitest (nouveau — aucun test runner n'existait dans ce projet).

**Spec:** `docs/superpowers/specs/2026-10-12-self-service-subscription-design.md`

## Global Constraints

- Palier **Starter** : 49 $ CAD/mois, limite de 3 zones actives.
- Palier **Pro** : 99 $ CAD/mois, zones illimitées (`zone_limit = null`).
- Essai gratuit de **10 jours**, carte de crédit obligatoire dès l'inscription (`payment_method_collection: "always"`, `trial_period_days: 10`).
- Statuts d'abonnement valides : `trialing`, `active`, `past_due`, `canceled`. `past_due`/`canceled` = accès en lecture seule (aucune écriture : zones, statut prospect, notes).
- Hors scope (YAGNI) : facturation annuelle, codes promo, changement de palier en libre-service, segment courtier hypothécaire.
- Package manager : **npm** (pas pnpm — voir commit `e61e530`).
- Toute nouvelle résolution de l'agence courante doit passer par `getCurrentAgenceId()` (Tâche 4) — ne jamais réintroduire `createServiceClient().from("agences").limit(1).single()`.

## Review Focus

- Un compte Starter qui a déjà 3 zones actives tente d'en ajouter une 4e → doit être bloqué avec un message explicite, pas un échec silencieux. (Tâche 12)
- Une inscription avec un email déjà utilisé dans Supabase Auth → l'erreur doit s'afficher sur `/signup`, pas de redirection aveugle vers une page cassée. (Tâche 11)
- Un webhook Stripe arrive avec une signature absente ou invalide → doit retourner 400 et ne jamais toucher la base de données. (Tâche 9)
- Un utilisateur connecté à l'agence A visite `/prospects/<id-de-l-agence-B>` → doit recevoir un 404, jamais les données d'une autre agence. (Tâche 6)
- Un paiement échoue après l'essai (`invoice.payment_failed`) → les actions d'écriture (ajouter une zone, changer un statut, modifier une note) doivent être bloquées, pas seulement une bannière cosmétique sans effet réel. (Tâche 13)

---

## Avertissement de contexte (résolu)

Le domaine Supabase (`wvmmhxbonemgraokcyou.supabase.co`) ne résolvait pas en DNS au moment de l'écriture initiale de ce plan ; le projet a depuis été réactivé et est accessible. Le schéma réel de `agences` et `users` a été confirmé via l'API PostgREST (`/rest/v1/` en `Accept: application/openapi+json`) le 2026-10-13 :

- `agences` : `id` (uuid, PK, défaut `gen_random_uuid()`), `nom` (text, requis), `code_postal` (text), `created_at` (timestamptz, défaut `now()`). **Pas encore** de colonnes de facturation — c'est l'objet de la Tâche 7.
- `users` : `id` (uuid, PK), `agence_id` (uuid, FK → `agences.id`), `role` (text). **Pas de colonne `email`** — contrairement à l'hypothèse initiale de ce plan. L'email de l'utilisateur vit uniquement dans `auth.users` (géré par Supabase Auth) ; la Tâche 11 a été corrigée en conséquence pour ne plus insérer d'`email` dans `users`.

Les Tâches 7 et 11 ci-dessous reflètent déjà ce schéma confirmé — les étapes de vérification manuelle qu'elles contenaient à ce sujet sont conservées à titre de garde-fou mais ne sont plus bloquantes.

---

## File Structure

| Fichier | Rôle |
|---|---|
| `vitest.config.ts` (create) | Config du nouveau test runner |
| `src/lib/plans.ts` (create) | Config des paliers (prix, limite de zones) — pur, testé |
| `src/lib/subscription.ts` (create) | Règles pures : accès écriture selon statut, limite de zones atteinte — testé |
| `src/lib/agence.ts` (create) | Résolution de l'agence de l'utilisateur connecté + lecture des infos de facturation |
| `src/lib/zones.ts` (modify) | `getZoneFilters` scopé par agence |
| `src/app/(app)/zones/page.tsx` (modify) | Isolation multi-tenant + limite de zones + blocage lecture seule |
| `src/app/(app)/dashboard/page.tsx` (modify) | Isolation multi-tenant |
| `src/app/(app)/prospects/page.tsx` (modify) | Isolation multi-tenant |
| `src/app/(app)/prospects/[id]/page.tsx` (modify) | Isolation multi-tenant (corrige une fuite de lecture) + blocage lecture seule |
| `src/app/api/geocode/[id]/route.ts` (modify) | Authentification + isolation multi-tenant (actuellement totalement public) |
| `supabase/migrations/0004_billing_columns.sql` (create) | Colonnes Stripe/abonnement sur `agences` |
| `src/lib/stripe.ts` (create) | Client Stripe + construction des paramètres Checkout — testé |
| `src/lib/stripe-webhook-mapper.ts` (create) | Traduction événement Stripe → mise à jour `agences` — testé |
| `src/app/api/webhooks/stripe/route.ts` (create) | Endpoint webhook Stripe |
| `src/app/signup/page.tsx` (create) | Page d'inscription publique |
| `src/components/signup-form.tsx` (create) | Formulaire d'inscription |
| `src/app/signup/actions.ts` (create) | Server action d'inscription (compte + agence + Checkout) |
| `src/proxy.ts` (modify) | Ajoute `/signup` aux chemins publics |
| `src/app/(app)/layout.tsx` (modify) | Bannière lecture seule + lien portail de facturation |
| `.env.local` / `.env` (modify) | Nouvelles variables Stripe + site URL |

---

### Tâche 1 : Mettre en place Vitest

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`
- Create: `src/lib/__tests__/sanity.test.ts`

**Interfaces:**
- Produces: commande `npm test` exécutant `vitest run`, config avec `STRIPE_SECRET_KEY` factice injectée (nécessaire pour les tâches 8-9, où `src/lib/stripe.ts` instancie le client Stripe au chargement du module).

- [ ] **Step 1: Installer Vitest**

```bash
npm install -D vitest
```

- [ ] **Step 2: Créer la config Vitest**

```ts
// vitest.config.ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    env: {
      // Clé factice : évite que l'import de src/lib/stripe.ts échoue au chargement
      // du module pendant les tests (le SDK Stripe exige une clé non vide).
      STRIPE_SECRET_KEY: "sk_test_dummy_for_unit_tests",
    },
  },
});
```

- [ ] **Step 3: Ajouter le script `test` dans package.json**

Dans `package.json`, section `scripts`, ajouter :

```json
"test": "vitest run"
```

- [ ] **Step 4: Écrire un test de sanité**

```ts
// src/lib/__tests__/sanity.test.ts
import { describe, it, expect } from "vitest";

describe("vitest setup", () => {
  it("runs", () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 5: Lancer les tests**

Run: `npm test`
Expected: 1 fichier de test, 1 test, PASS.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json vitest.config.ts src/lib/__tests__/sanity.test.ts
git commit -m "test: ajoute vitest comme test runner"
```

---

### Tâche 2 : Configuration des paliers (`src/lib/plans.ts`)

**Files:**
- Create: `src/lib/plans.ts`
- Test: `src/lib/__tests__/plans.test.ts`

**Interfaces:**
- Produces: `type Plan = "starter" | "pro"`, `getPlanConfig(plan: Plan): PlanConfig` avec `PlanConfig = { label: string; priceCad: number; zoneLimit: number | null; stripePriceEnvVar: "STRIPE_PRICE_STARTER" | "STRIPE_PRICE_PRO" }`. Utilisé par les Tâches 8, 11, 12.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/__tests__/plans.test.ts
import { describe, it, expect } from "vitest";
import { getPlanConfig } from "../plans";

describe("getPlanConfig", () => {
  it("starter: 3 zones, 49 CAD/mois", () => {
    const config = getPlanConfig("starter");
    expect(config.zoneLimit).toBe(3);
    expect(config.priceCad).toBe(49);
    expect(config.stripePriceEnvVar).toBe("STRIPE_PRICE_STARTER");
  });

  it("pro: zones illimitées, 99 CAD/mois", () => {
    const config = getPlanConfig("pro");
    expect(config.zoneLimit).toBeNull();
    expect(config.priceCad).toBe(99);
    expect(config.stripePriceEnvVar).toBe("STRIPE_PRICE_PRO");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- plans`
Expected: FAIL — `Cannot find module '../plans'`

- [ ] **Step 3: Write minimal implementation**

```ts
// src/lib/plans.ts
export type Plan = "starter" | "pro";

export type PlanConfig = {
  label: string;
  priceCad: number;
  zoneLimit: number | null;
  stripePriceEnvVar: "STRIPE_PRICE_STARTER" | "STRIPE_PRICE_PRO";
};

const PLAN_CONFIG: Record<Plan, PlanConfig> = {
  starter: {
    label: "Starter",
    priceCad: 49,
    zoneLimit: 3,
    stripePriceEnvVar: "STRIPE_PRICE_STARTER",
  },
  pro: {
    label: "Pro",
    priceCad: 99,
    zoneLimit: null,
    stripePriceEnvVar: "STRIPE_PRICE_PRO",
  },
};

export function getPlanConfig(plan: Plan): PlanConfig {
  return PLAN_CONFIG[plan];
}

export function isValidPlan(value: string): value is Plan {
  return value === "starter" || value === "pro";
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- plans`
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/plans.ts src/lib/__tests__/plans.test.ts
git commit -m "feat(billing): ajoute la config des paliers Starter/Pro"
```

---

### Tâche 3 : Règles d'accès pures (`src/lib/subscription.ts`)

**Files:**
- Create: `src/lib/subscription.ts`
- Test: `src/lib/__tests__/subscription.test.ts`

**Interfaces:**
- Consumes: aucune
- Produces: `type SubscriptionStatus = "trialing" | "active" | "past_due" | "canceled"`, `isWriteAllowed(status: SubscriptionStatus | null): boolean`, `isZoneLimitReached(activeZoneCount: number, zoneLimit: number | null): boolean`. Utilisé par les Tâches 4, 12, 13.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/__tests__/subscription.test.ts
import { describe, it, expect } from "vitest";
import { isWriteAllowed, isZoneLimitReached } from "../subscription";

describe("isWriteAllowed", () => {
  it("autorise l'écriture en période d'essai", () => {
    expect(isWriteAllowed("trialing")).toBe(true);
  });
  it("autorise l'écriture quand l'abonnement est actif", () => {
    expect(isWriteAllowed("active")).toBe(true);
  });
  it("bloque l'écriture quand le paiement est en échec", () => {
    expect(isWriteAllowed("past_due")).toBe(false);
  });
  it("bloque l'écriture quand l'abonnement est annulé", () => {
    expect(isWriteAllowed("canceled")).toBe(false);
  });
  it("bloque l'écriture quand le statut est inconnu", () => {
    expect(isWriteAllowed(null)).toBe(false);
  });
});

describe("isZoneLimitReached", () => {
  it("jamais atteinte si la limite est illimitée (null)", () => {
    expect(isZoneLimitReached(1000, null)).toBe(false);
  });
  it("atteinte quand le compte égale la limite (cas Starter à 3 zones)", () => {
    expect(isZoneLimitReached(3, 3)).toBe(true);
  });
  it("non atteinte sous la limite", () => {
    expect(isZoneLimitReached(2, 3)).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- subscription`
Expected: FAIL — `Cannot find module '../subscription'`

- [ ] **Step 3: Write minimal implementation**

```ts
// src/lib/subscription.ts
export type SubscriptionStatus = "trialing" | "active" | "past_due" | "canceled";

export function isWriteAllowed(status: SubscriptionStatus | null): boolean {
  return status === "trialing" || status === "active";
}

export function isZoneLimitReached(activeZoneCount: number, zoneLimit: number | null): boolean {
  if (zoneLimit === null) return false;
  return activeZoneCount >= zoneLimit;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- subscription`
Expected: PASS (8 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/subscription.ts src/lib/__tests__/subscription.test.ts
git commit -m "feat(billing): ajoute les règles d'accès écriture et limite de zones"
```

---

### Tâche 4 : Résolution de l'agence courante (`src/lib/agence.ts`)

**Files:**
- Create: `src/lib/agence.ts`
- Test: `src/lib/__tests__/agence.test.ts`

**Interfaces:**
- Consumes: un `SupabaseClient` (de `@supabase/supabase-js`)
- Produces: `getCurrentAgenceId(supabase: SupabaseClient): Promise<string | null>`, `getAgenceBillingInfo(agenceId: string): Promise<{ subscriptionStatus: SubscriptionStatus | null; zoneLimit: number | null } | null>`. Utilisé par les Tâches 5, 6, 12, 13.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/__tests__/agence.test.ts
import { describe, it, expect } from "vitest";
import { getCurrentAgenceId } from "../agence";
import type { SupabaseClient } from "@supabase/supabase-js";

function fakeClient(opts: { userId: string | null; agenceId?: string | null; queryError?: boolean }): SupabaseClient {
  return {
    auth: {
      getUser: async () => ({ data: { user: opts.userId ? { id: opts.userId } : null } }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () =>
            opts.queryError
              ? { data: null, error: new Error("boom") }
              : { data: { agence_id: opts.agenceId ?? null }, error: null },
        }),
      }),
    }),
  } as unknown as SupabaseClient;
}

describe("getCurrentAgenceId", () => {
  it("retourne l'agence_id de l'utilisateur connecté", async () => {
    const client = fakeClient({ userId: "u1", agenceId: "a1" });
    await expect(getCurrentAgenceId(client)).resolves.toBe("a1");
  });

  it("retourne null si personne n'est connecté", async () => {
    const client = fakeClient({ userId: null });
    await expect(getCurrentAgenceId(client)).resolves.toBeNull();
  });

  it("retourne null si la recherche dans users échoue", async () => {
    const client = fakeClient({ userId: "u1", queryError: true });
    await expect(getCurrentAgenceId(client)).resolves.toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- agence`
Expected: FAIL — `Cannot find module '../agence'`

- [ ] **Step 3: Write minimal implementation**

```ts
// src/lib/agence.ts
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/server";
import type { SubscriptionStatus } from "@/lib/subscription";

export async function getCurrentAgenceId(supabase: SupabaseClient): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("users")
    .select("agence_id")
    .eq("id", user.id)
    .single();

  if (error || !data) return null;
  return (data as { agence_id: string | null }).agence_id;
}

export async function getAgenceBillingInfo(
  agenceId: string
): Promise<{ subscriptionStatus: SubscriptionStatus | null; zoneLimit: number | null } | null> {
  const supabaseAdmin = createServiceClient();
  const { data, error } = await supabaseAdmin
    .from("agences")
    .select("subscription_status, zone_limit")
    .eq("id", agenceId)
    .single();

  if (error || !data) return null;
  return {
    subscriptionStatus: data.subscription_status as SubscriptionStatus | null,
    zoneLimit: data.zone_limit as number | null,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- agence`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/agence.ts src/lib/__tests__/agence.test.ts
git commit -m "feat(multi-tenant): ajoute la résolution de l'agence courante"
```

---

### Tâche 5 : Isoler les zones par agence

**Files:**
- Modify: `src/lib/zones.ts`
- Modify: `src/app/(app)/zones/page.tsx`

**Interfaces:**
- Consumes: `getCurrentAgenceId` (Tâche 4)
- Produces: `getZoneFilters(agenceId: string)` (signature changée — tout appelant doit maintenant passer l'agence)

- [ ] **Step 1: Scoper `getZoneFilters` par agence**

```ts
// src/lib/zones.ts
import { createServiceClient } from "@/lib/supabase/server";

type ZoneFilter = {
  orFilter: string;
  fsaPrefixes: string[];
};

export async function getZoneFilters(agenceId: string): Promise<ZoneFilter | null> {
  const supa = createServiceClient();
  const { data } = await supa
    .from("zones")
    .select("code_postal, region_administrative, ville")
    .eq("actif", true)
    .eq("agence_id", agenceId);

  if (!data || data.length === 0) return null;

  const parts: string[] = [];
  const fsaPrefixes: string[] = [];

  for (const z of data) {
    if (z.code_postal) {
      parts.push(`code_postal.ilike.${z.code_postal}%`);
      fsaPrefixes.push(z.code_postal);
    }
    if (z.region_administrative) {
      parts.push(`region_administrative.eq.${z.region_administrative}`);
      parts.push(`municipalite.eq.${z.region_administrative}`);
    }
    if (z.ville) {
      parts.push(`municipalite.eq.${z.ville}`);
    }
  }

  if (parts.length === 0) return null;

  const unique = [...new Set(parts)];
  return { orFilter: unique.join(","), fsaPrefixes };
}
```

- [ ] **Step 2: Scoper toutes les server actions de `zones/page.tsx`**

Remplacer entièrement le contenu de `src/app/(app)/zones/page.tsx` par :

```tsx
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getCurrentAgenceId } from "@/lib/agence";

const REGIONS_QC = [
  "Bas-Saint-Laurent", "Saguenay–Lac-Saint-Jean", "Capitale-Nationale", "Mauricie",
  "Estrie", "Montréal", "Outaouais", "Abitibi-Témiscamingue", "Côte-Nord",
  "Nord-du-Québec", "Gaspésie–Îles-de-la-Madeleine", "Chaudière-Appalaches",
  "Laval", "Lanaudière", "Laurentides", "Montérégie", "Centre-du-Québec",
];

const ERROR_MESSAGES: Record<string, string> = {
  zone_limit_reached: "Limite de zones atteinte pour votre palier. Passez au palier Pro pour en ajouter davantage.",
  subscription_inactive: "Votre abonnement n'est plus actif. Mettez à jour votre moyen de paiement pour continuer.",
};

type ZoneRow = {
  id: string;
  code_postal: string | null;
  ville: string | null;
  region_administrative: string | null;
  actif: boolean | null;
  rayon_km: number | null;
};

async function addZone(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) return;

  const supabaseAdmin = createServiceClient();

  const code_postal = (formData.get("code_postal") as string ?? "").trim().toUpperCase() || null;
  const ville = (formData.get("ville") as string ?? "").trim() || null;
  const region = (formData.get("region_administrative") as string ?? "").trim();
  if (!region) return;

  await supabaseAdmin.from("zones").insert({
    agence_id: agenceId,
    code_postal,
    ville,
    region_administrative: region,
    actif: true,
  });

  revalidatePath("/zones");
}

async function deleteZone(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) return;

  const supabaseAdmin = createServiceClient();
  const id = formData.get("id") as string;
  if (!id) return;

  await supabaseAdmin.from("zones").delete().eq("id", id).eq("agence_id", agenceId);
  revalidatePath("/zones");
}

async function toggleZone(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) return;

  const supabaseAdmin = createServiceClient();
  const id = formData.get("id") as string;
  const actif = formData.get("actif") === "true";
  if (!id) return;

  await supabaseAdmin.from("zones").update({ actif: !actif }).eq("id", id).eq("agence_id", agenceId);
  revalidatePath("/zones");
}

type PageProps = { searchParams: Promise<{ error?: string }> };

export default async function ZonesPage({ searchParams }: PageProps) {
  const { error: errorCode } = await searchParams;
  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) redirect("/login");

  const supabaseAdmin = createServiceClient();
  const { data, error } = await supabaseAdmin
    .from("zones")
    .select("id, code_postal, ville, region_administrative, actif, rayon_km")
    .eq("agence_id", agenceId)
    .order("region_administrative", { ascending: true })
    .limit(200);

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
        <p className="text-sm text-red-700">Impossible de charger les zones : {error.message}</p>
      </div>
    );
  }

  const zones = (data ?? []) as ZoneRow[];
  const actives = zones.filter((z) => z.actif);

  const byRegion: Record<string, ZoneRow[]> = {};
  for (const z of zones) {
    const r = z.region_administrative ?? "Sans région";
    if (!byRegion[r]) byRegion[r] = [];
    byRegion[r].push(z);
  }

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-neutral-500">Périmètre commercial</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-neutral-950">Zones</h1>
        <p className="mt-2 max-w-3xl text-sm text-neutral-600">
          Définis les secteurs surveillés par l'agence : région administrative, préfixe postal (FSA 3 caractères) et ville.
        </p>
      </section>

      {errorCode && ERROR_MESSAGES[errorCode] && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {ERROR_MESSAGES[errorCode]}
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-neutral-500">Zones configurées</p>
          <p className="mt-3 text-3xl font-semibold text-neutral-950">{zones.length}</p>
          <p className="mt-2 text-xs text-neutral-500">{Object.keys(byRegion).length} région{Object.keys(byRegion).length > 1 ? "s" : ""}</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-neutral-500">Zones actives</p>
          <p className="mt-3 text-3xl font-semibold text-neutral-950">{actives.length}</p>
          <p className="mt-2 text-xs text-neutral-500">Périmètre actuellement exploité</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-neutral-500">Régions couvertes</p>
          <p className="mt-3 text-3xl font-semibold text-neutral-950">{Object.keys(byRegion).length}</p>
          <p className="mt-2 text-xs text-neutral-500">Régions administratives</p>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          {zones.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-10 text-center text-sm text-neutral-500">
              Aucune zone configurée — ajoute ta première zone ci-contre.
            </div>
          ) : (
            Object.entries(byRegion).map(([region, regionZones]) => (
              <div key={region} className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
                <div className="border-b border-neutral-100 bg-neutral-50 px-5 py-3">
                  <h2 className="text-sm font-semibold text-neutral-700">{region}</h2>
                </div>
                <table className="min-w-full text-sm">
                  <thead className="text-left text-neutral-500">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Préfixe postal</th>
                      <th className="px-5 py-2.5 font-medium">Ville</th>
                      <th className="px-5 py-2.5 font-medium">Statut</th>
                      <th className="px-5 py-2.5 font-medium"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {regionZones.map((zone) => (
                      <tr key={zone.id} className="border-t border-neutral-100">
                        <td className="px-5 py-3">
                          <span className="rounded bg-neutral-100 px-2 py-0.5 font-mono text-sm font-semibold text-neutral-900">
                            {zone.code_postal ?? "—"}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-neutral-600">{zone.ville ?? "—"}</td>
                        <td className="px-5 py-3">
                          <form action={toggleZone}>
                            <input type="hidden" name="id" value={zone.id} />
                            <input type="hidden" name="actif" value={String(zone.actif)} />
                            <button
                              type="submit"
                              className={`rounded-full px-2.5 py-1 text-xs font-medium transition hover:opacity-80 ${
                                zone.actif ? "bg-emerald-100 text-emerald-800" : "bg-neutral-100 text-neutral-700"
                              }`}
                            >
                              {zone.actif ? "Active" : "Inactive"}
                            </button>
                          </form>
                        </td>
                        <td className="px-5 py-3">
                          <form action={deleteZone}>
                            <input type="hidden" name="id" value={zone.id} />
                            <button type="submit" className="text-xs text-neutral-400 hover:text-red-600 transition">
                              Supprimer
                            </button>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-neutral-950">Ajouter une zone</h2>
            <p className="mt-1 text-sm text-neutral-500">
              Le préfixe postal FSA correspond aux 3 premiers caractères (ex&nbsp;: H2S, H1S, G1K).
            </p>

            <form action={addZone} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-neutral-700">Région administrative</label>
                <select
                  name="region_administrative"
                  required
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 outline-none focus:border-neutral-950"
                >
                  <option value="">— Choisir —</option>
                  {REGIONS_QC.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-neutral-700">
                  Préfixe postal FSA (3 car.) <span className="text-neutral-400 font-normal">(optionnel)</span>
                </label>
                <input
                  type="text"
                  name="code_postal"
                  maxLength={3}
                  placeholder="ex : H2S  (optionnel)"
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-sm uppercase text-neutral-900 outline-none focus:border-neutral-950"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-neutral-700">
                  Ville / Arrondissement <span className="text-neutral-400 font-normal">(optionnel)</span>
                </label>
                <input
                  type="text"
                  name="ville"
                  placeholder="ex : Rosemont, Plateau-Mont-Royal"
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 outline-none focus:border-neutral-950"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-neutral-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-800"
              >
                Ajouter la zone
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-neutral-950">Exemples de FSA Montréal</h2>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-neutral-600">
              {[
                ["H2S", "Rosemont"], ["H1S", "Mercier"], ["H2J", "Plateau-Mont-Royal"],
                ["H3H", "Ville-Marie"], ["H4E", "LaSalle"], ["H8R", "Lachine"],
              ].map(([fsa, nom]) => (
                <div key={fsa} className="rounded-lg bg-neutral-50 px-3 py-2">
                  <span className="font-mono font-semibold text-neutral-900">{fsa}</span>
                  <span className="ml-2 text-neutral-500">{nom}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
```

Note : la limite de zones (`zone_limit_reached`) et le blocage lecture seule (`subscription_inactive`) seront branchés dans `addZone` aux Tâches 12 et 13 — cette tâche-ci se limite à l'isolation par agence et pose juste l'affichage d'erreur générique.

- [ ] **Step 3: Vérification manuelle**

1. Dans Supabase Studio, créer deux lignes `agences` de test (`Agence A`, `Agence B`) et deux comptes `auth.users` + lignes `users` liées respectivement.
2. Se connecter en tant qu'utilisateur de l'Agence A, ajouter une zone "Capitale-Nationale".
3. Se connecter en tant qu'utilisateur de l'Agence B — vérifier que la zone de l'Agence A n'apparaît pas sur `/zones`.
4. Depuis l'Agence B, tenter de désactiver/supprimer une zone en forgeant l'`id` de la zone de l'Agence A (via les devtools du formulaire) — vérifier qu'aucune ligne n'est affectée (la requête inclut `.eq("agence_id", agenceId)`).

- [ ] **Step 4: Commit**

```bash
git add src/lib/zones.ts "src/app/(app)/zones/page.tsx"
git commit -m "fix(multi-tenant): isole les zones par agence"
```

---

### Tâche 6 : Isoler les prospects par agence (corrige une fuite de lecture)

**Files:**
- Modify: `src/app/(app)/dashboard/page.tsx`
- Modify: `src/app/(app)/prospects/page.tsx`
- Modify: `src/app/(app)/prospects/[id]/page.tsx`
- Modify: `src/app/api/geocode/[id]/route.ts`

**Interfaces:**
- Consumes: `getCurrentAgenceId` (Tâche 4), `getZoneFilters(agenceId)` (Tâche 5)

- [ ] **Step 1: Scoper `dashboard/page.tsx`**

Dans `src/app/(app)/dashboard/page.tsx`, remplacer l'import et le début de la fonction :

```tsx
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import DashboardCharts from "@/components/dashboard-charts";
import { getZoneFilters } from "@/lib/zones";
import { getCurrentAgenceId } from "@/lib/agence";
```

Remplacer les lignes 26-37 (corps de `DashboardPage` avant les requêtes) par :

```tsx
export default async function DashboardPage() {
  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) redirect("/login");

  const supabaseAdmin = createServiceClient();
  const zoneFilters = await getZoneFilters(agenceId);
  const zoneFilter = zoneFilters?.orFilter ?? null;
  const fsaPrefixes = zoneFilters?.fsaPrefixes ?? null;

  let prospectsQuery = supabaseAdmin
    .from("prospects")
    .select("id, adresse, code_postal, score, annee_construction, statut")
    .eq("agence_id", agenceId)
    .order("score", { ascending: false })
    .limit(500);
  if (zoneFilter) prospectsQuery = prospectsQuery.or(zoneFilter);

  let chartQuery = supabaseAdmin
    .from("prospects")
    .select("annee_construction, statut, score")
    .eq("agence_id", agenceId)
    .limit(500);
  if (zoneFilter) chartQuery = chartQuery.or(zoneFilter);
```

Le reste de la fonction (lignes 45 à la fin) reste inchangé.

- [ ] **Step 2: Scoper `prospects/page.tsx`**

Dans `src/app/(app)/prospects/page.tsx`, remplacer l'import et le début de la fonction :

```tsx
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import ProspectsSync from "@/components/prospects-sync";
import { getZoneFilters } from "@/lib/zones";
import { getCurrentAgenceId } from "@/lib/agence";
```

Remplacer les lignes 28-39 par :

```tsx
export default async function ProspectsPage({ searchParams }: PageProps) {
  const { periode, statut } = await searchParams;
  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) redirect("/login");

  const supabaseAdmin = createServiceClient();
  const zoneFilters = await getZoneFilters(agenceId);

  let query = supabaseAdmin
    .from("prospects")
    .select("id, adresse, code_postal, score, annee_construction, statut, latitude, longitude")
    .eq("agence_id", agenceId)
    .order("score", { ascending: false })
    .limit(500);

  if (zoneFilters) query = query.or(zoneFilters.orFilter);
```

Le reste de la fonction reste inchangé.

- [ ] **Step 3: Scoper `prospects/[id]/page.tsx`**

Dans `src/app/(app)/prospects/[id]/page.tsx`, remplacer l'import :

```tsx
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getCurrentAgenceId } from "@/lib/agence";
```

Remplacer les lignes 65-75 (début de `ProspectDetailPage` jusqu'à la requête) par :

```tsx
export default async function ProspectDetailPage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) redirect("/login");

  const supabaseAdmin = createServiceClient();

  const { data, error } = await supabaseAdmin
    .from("prospects")
    .select(`id, adresse, code_postal, municipalite, region_administrative, mrc, score,
             annee_construction, annees_detention, evaluation_municipale, type_immeuble,
             nb_logements, is_societe, statut, notes, source, type_bien, latitude, longitude`)
    .eq("id", id)
    .eq("agence_id", agenceId)
    .single();

  if (error) notFound();
```

(`redirect` est déjà importé de `next/navigation` dans ce fichier — vérifier qu'il l'est toujours après l'édition.) Le reste de la fonction reste inchangé : une requête `.single()` sur un `id` appartenant à une autre agence ne retournera aucune ligne, donc `error` sera défini et `notFound()` s'exécutera — c'est exactement le comportement attendu pour le Review Focus sur la fuite de lecture.

- [ ] **Step 4: Sécuriser `api/geocode/[id]/route.ts`**

Ce endpoint est aujourd'hui totalement public (aucune vérification d'authentification), et n'importe qui peut modifier les coordonnées de n'importe quel prospect. Remplacer le début du fichier :

```ts
import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getCurrentAgenceId } from "@/lib/agence";
```

Remplacer la fonction `POST` (lignes 35-85) :

```ts
export async function POST(_req: NextRequest, { params }: RouteParams) {
  const { id } = await params;

  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  const supabaseAdmin = createServiceClient();

  const { data: prospect, error } = await supabaseAdmin
    .from("prospects")
    .select("id, adresse, municipalite")
    .eq("id", id)
    .eq("agence_id", agenceId)
    .single();

  if (error || !prospect) {
    return NextResponse.json({ error: "Prospect introuvable" }, { status: 404 });
  }

  if (!prospect.adresse) {
    return NextResponse.json({ error: "Adresse manquante" }, { status: 400 });
  }

  const ville = prospect.municipalite ?? "Québec";
  const expanded = expandAddress(prospect.adresse);
  const query = `${expanded}, ${ville}, Québec, Canada`;

  const hit = await nominatim(query);

  if (!hit) {
    return NextResponse.json({ error: "Adresse introuvable" }, { status: 404 });
  }

  const lat = parseFloat(hit.lat);
  const lon = parseFloat(hit.lon);
  const postal: string | null = hit.address?.postcode ?? null;

  if (lat < QC_LAT.min || lat > QC_LAT.max || lon < QC_LON.min || lon > QC_LON.max) {
    return NextResponse.json({ error: "Coordonnées hors Québec" }, { status: 422 });
  }

  const update: Record<string, unknown> = { latitude: lat, longitude: lon };
  if (postal) update.code_postal = postal;

  const { error: updateError } = await supabaseAdmin
    .from("prospects")
    .update(update)
    .eq("id", id)
    .eq("agence_id", agenceId);

  if (updateError) {
    return NextResponse.json({ error: "Erreur de mise à jour" }, { status: 500 });
  }

  return NextResponse.json({ latitude: lat, longitude: lon, code_postal: postal });
}
```

- [ ] **Step 5: Vérification manuelle**

1. Avec les deux comptes de test de la Tâche 5, créer un prospect pour l'Agence A (ligne directe dans Supabase Studio avec `agence_id` de l'Agence A).
2. Connecté en tant qu'Agence B, visiter `/prospects/<id-du-prospect-agence-A>` → doit afficher une page 404 Next.js, jamais les données du prospect.
3. Connecté en tant qu'Agence B, vérifier que `/dashboard` et `/prospects` n'affichent aucun prospect de l'Agence A.
4. Avec un `curl` non authentifié (sans cookie de session), appeler `POST /api/geocode/<id-du-prospect-agence-A>` → doit retourner 401.

- [ ] **Step 6: Commit**

```bash
git add "src/app/(app)/dashboard/page.tsx" "src/app/(app)/prospects/page.tsx" "src/app/(app)/prospects/[id]/page.tsx" "src/app/api/geocode/[id]/route.ts"
git commit -m "fix(multi-tenant): isole les prospects par agence et authentifie le geocoding"
```

---

### Tâche 7 : Migration — colonnes de facturation sur `agences`

**Files:**
- Create: `supabase/migrations/0004_billing_columns.sql`

**Interfaces:**
- Produces: colonnes `agences.stripe_customer_id`, `agences.stripe_subscription_id`, `agences.plan`, `agences.subscription_status`, `agences.trial_ends_at`, `agences.zone_limit` — consommées par les Tâches 9, 11, 12, 13.

- [ ] **Step 1: Schéma de départ confirmé**

`agences` a déjà été confirmée accessible avec les colonnes `id, nom, code_postal, created_at` (voir l'avertissement de contexte en tête de ce plan). Avant d'exécuter la migration, relancer rapidement `select column_name from information_schema.columns where table_name = 'agences';` dans le SQL Editor de Supabase Studio pour confirmer qu'aucune des 6 colonnes à ajouter n'existe déjà sous un autre nom (évite un conflit de nom avec `add column if not exists`).

- [ ] **Step 2: Écrire la migration**

```sql
-- Migration 0004: colonnes de facturation sur agences

alter table agences
  add column if not exists stripe_customer_id     text,
  add column if not exists stripe_subscription_id  text,
  add column if not exists plan                    text,
  add column if not exists subscription_status     text,
  add column if not exists trial_ends_at           timestamptz,
  add column if not exists zone_limit              integer;

alter table agences
  add constraint agences_plan_check
    check (plan is null or plan in ('starter', 'pro'));

alter table agences
  add constraint agences_subscription_status_check
    check (subscription_status is null or subscription_status in ('trialing', 'active', 'past_due', 'canceled'));
```

- [ ] **Step 3: Appliquer la migration**

Run: `supabase db push` (ou coller le contenu dans le SQL Editor de Supabase Studio si le CLI n'est pas lié au projet).
Expected: les 6 colonnes existent sur `agences`, confirmable via `select stripe_customer_id, stripe_subscription_id, plan, subscription_status, trial_ends_at, zone_limit from agences limit 1;`.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/0004_billing_columns.sql
git commit -m "feat(billing): ajoute les colonnes d'abonnement sur agences"
```

---

### Tâche 8 : Client Stripe + construction de la session Checkout

**Files:**
- Modify: `package.json` (ajoute `stripe`)
- Create: `src/lib/stripe.ts`
- Test: `src/lib/__tests__/stripe.test.ts`
- Modify: `.env.local`, `.env` (nouvelles variables)

**Interfaces:**
- Consumes: `Plan`, `getPlanConfig` (Tâche 2)
- Produces: `stripe` (client Stripe partagé), `buildCheckoutSessionParams(opts): Stripe.Checkout.SessionCreateParams`. Utilisé par les Tâches 9, 11, 13.

- [ ] **Step 1: Installer le SDK Stripe**

```bash
npm install stripe
```

- [ ] **Step 2: Write the failing test**

```ts
// src/lib/__tests__/stripe.test.ts
import { describe, it, expect, beforeEach } from "vitest";
import { buildCheckoutSessionParams } from "../stripe";

describe("buildCheckoutSessionParams", () => {
  beforeEach(() => {
    process.env.STRIPE_PRICE_STARTER = "price_starter_test";
    process.env.STRIPE_PRICE_PRO = "price_pro_test";
  });

  it("construit une session d'abonnement avec essai de 10 jours et carte obligatoire", () => {
    const params = buildCheckoutSessionParams({
      plan: "starter",
      agenceId: "agence-1",
      customerEmail: "test@exemple.ca",
      siteUrl: "https://example.vercel.app",
    });

    expect(params.mode).toBe("subscription");
    expect(params.payment_method_collection).toBe("always");
    expect(params.subscription_data?.trial_period_days).toBe(10);
    expect(params.subscription_data?.metadata?.agence_id).toBe("agence-1");
    expect(params.line_items?.[0]).toEqual({ price: "price_starter_test", quantity: 1 });
  });

  it("sélectionne le prix Pro pour le palier pro", () => {
    const params = buildCheckoutSessionParams({
      plan: "pro",
      agenceId: "agence-2",
      customerEmail: "test@exemple.ca",
      siteUrl: "https://example.vercel.app",
    });
    expect(params.line_items?.[0]).toEqual({ price: "price_pro_test", quantity: 1 });
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npm test -- stripe`
Expected: FAIL — `Cannot find module '../stripe'`

- [ ] **Step 4: Write minimal implementation**

```ts
// src/lib/stripe.ts
import Stripe from "stripe";
import { getPlanConfig, type Plan } from "@/lib/plans";

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

export function buildCheckoutSessionParams(opts: {
  plan: Plan;
  agenceId: string;
  customerEmail: string;
  siteUrl: string;
}): Stripe.Checkout.SessionCreateParams {
  const planConfig = getPlanConfig(opts.plan);
  const priceId = process.env[planConfig.stripePriceEnvVar]!;

  return {
    mode: "subscription",
    customer_email: opts.customerEmail,
    line_items: [{ price: priceId, quantity: 1 }],
    payment_method_collection: "always",
    subscription_data: {
      trial_period_days: 10,
      metadata: { agence_id: opts.agenceId },
    },
    metadata: { agence_id: opts.agenceId },
    success_url: `${opts.siteUrl}/dashboard?checkout=success`,
    cancel_url: `${opts.siteUrl}/signup?checkout=cancelled`,
  };
}
```

Note : si TypeScript signale que `apiVersion` est requis par le constructeur `Stripe(...)`, ajouter la version imprimée par `npm info stripe version` au moment de l'implémentation, ex. `new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: "<version>" })`.

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test -- stripe`
Expected: PASS (2 tests)

- [ ] **Step 6: Créer les produits Stripe et ajouter les variables d'environnement**

Dans le dashboard Stripe (mode test) : créer deux produits récurrents mensuels — "MandatFinder Starter" à 49 CAD et "MandatFinder Pro" à 99 CAD. Copier les `price_id` générés.

Ajouter dans `.env.local` :

```
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_STARTER=price_...
STRIPE_PRICE_PRO=price_...
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Ajouter les mêmes clés (avec les valeurs de production) dans les variables d'environnement du projet Vercel (`vercel env add`), et `NEXT_PUBLIC_SITE_URL=https://mandat-finder-six.vercel.app` pour la prod.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json src/lib/stripe.ts src/lib/__tests__/stripe.test.ts
git commit -m "feat(billing): ajoute le client Stripe et la construction de session Checkout"
```

(Ne pas commiter `.env.local` — déjà dans `.gitignore`.)

---

### Tâche 9 : Webhook Stripe

**Files:**
- Create: `src/lib/stripe-webhook-mapper.ts`
- Test: `src/lib/__tests__/stripe-webhook-mapper.test.ts`
- Create: `src/app/api/webhooks/stripe/route.ts`

**Interfaces:**
- Consumes: `stripe` (Tâche 8)
- Produces: `mapStripeEventToAgenceUpdate(event: Stripe.Event): AgenceUpdate | null`, route `POST /api/webhooks/stripe`.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/__tests__/stripe-webhook-mapper.test.ts
import { describe, it, expect } from "vitest";
import { mapStripeEventToAgenceUpdate } from "../stripe-webhook-mapper";
import type Stripe from "stripe";

function fakeEvent(type: string, object: Record<string, unknown>): Stripe.Event {
  return { type, data: { object } } as unknown as Stripe.Event;
}

describe("mapStripeEventToAgenceUpdate", () => {
  it("checkout.session.completed → enregistre les IDs Stripe, matché par metadata.agence_id", () => {
    const event = fakeEvent("checkout.session.completed", {
      customer: "cus_1", subscription: "sub_1", metadata: { agence_id: "agence-1" },
    });
    expect(mapStripeEventToAgenceUpdate(event)).toEqual({
      matchBy: "metadata_agence_id",
      matchValue: "agence-1",
      update: { stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1" },
    });
  });

  it("checkout.session.completed sans agence_id en metadata → ignoré", () => {
    const event = fakeEvent("checkout.session.completed", {
      customer: "cus_1", subscription: "sub_1", metadata: {},
    });
    expect(mapStripeEventToAgenceUpdate(event)).toBeNull();
  });

  it("customer.subscription.updated → met à jour le statut, matché par stripe_customer_id", () => {
    const event = fakeEvent("customer.subscription.updated", { customer: "cus_1", status: "active" });
    expect(mapStripeEventToAgenceUpdate(event)).toEqual({
      matchBy: "stripe_customer_id", matchValue: "cus_1", update: { subscription_status: "active" },
    });
  });

  it("customer.subscription.deleted → canceled", () => {
    const event = fakeEvent("customer.subscription.deleted", { customer: "cus_1" });
    expect(mapStripeEventToAgenceUpdate(event)).toEqual({
      matchBy: "stripe_customer_id", matchValue: "cus_1", update: { subscription_status: "canceled" },
    });
  });

  it("invoice.payment_failed → past_due", () => {
    const event = fakeEvent("invoice.payment_failed", { customer: "cus_1" });
    expect(mapStripeEventToAgenceUpdate(event)).toEqual({
      matchBy: "stripe_customer_id", matchValue: "cus_1", update: { subscription_status: "past_due" },
    });
  });

  it("événement non géré → ignoré", () => {
    const event = fakeEvent("ping", {});
    expect(mapStripeEventToAgenceUpdate(event)).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- stripe-webhook-mapper`
Expected: FAIL — `Cannot find module '../stripe-webhook-mapper'`

- [ ] **Step 3: Write minimal implementation**

```ts
// src/lib/stripe-webhook-mapper.ts
import type Stripe from "stripe";

export type AgenceUpdate = {
  matchBy: "metadata_agence_id" | "stripe_customer_id";
  matchValue: string;
  update: Record<string, unknown>;
};

export function mapStripeEventToAgenceUpdate(event: Stripe.Event): AgenceUpdate | null {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      const agenceId = session.metadata?.agence_id;
      if (!agenceId) return null;
      return {
        matchBy: "metadata_agence_id",
        matchValue: agenceId,
        update: {
          stripe_customer_id: session.customer as string,
          stripe_subscription_id: session.subscription as string,
        },
      };
    }
    case "customer.subscription.updated": {
      const sub = event.data.object as Stripe.Subscription;
      return {
        matchBy: "stripe_customer_id",
        matchValue: sub.customer as string,
        update: { subscription_status: sub.status },
      };
    }
    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      return {
        matchBy: "stripe_customer_id",
        matchValue: sub.customer as string,
        update: { subscription_status: "canceled" },
      };
    }
    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      if (!invoice.customer) return null;
      return {
        matchBy: "stripe_customer_id",
        matchValue: invoice.customer as string,
        update: { subscription_status: "past_due" },
      };
    }
    default:
      return null;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- stripe-webhook-mapper`
Expected: PASS (6 tests)

- [ ] **Step 5: Créer la route webhook**

```ts
// src/app/api/webhooks/stripe/route.ts
import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { mapStripeEventToAgenceUpdate } from "@/lib/stripe-webhook-mapper";
import { createServiceClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!signature) {
    return NextResponse.json({ error: "Signature manquante" }, { status: 400 });
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch {
    return NextResponse.json({ error: "Signature invalide" }, { status: 400 });
  }

  const mapped = mapStripeEventToAgenceUpdate(event);
  if (!mapped) {
    return NextResponse.json({ received: true });
  }

  const supabaseAdmin = createServiceClient();
  const column = mapped.matchBy === "metadata_agence_id" ? "id" : "stripe_customer_id";

  await supabaseAdmin.from("agences").update(mapped.update).eq(column, mapped.matchValue);

  return NextResponse.json({ received: true });
}
```

Note : `/api/webhooks/stripe` est automatiquement exclu de l'authentification par `src/proxy.ts` (le matcher exclut déjà tout le préfixe `api/`) — aucune modification du proxy n'est nécessaire pour cette route.

- [ ] **Step 6: Vérification manuelle avec Stripe CLI**

```bash
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

Dans un autre terminal :

```bash
stripe trigger checkout.session.completed
stripe trigger customer.subscription.updated
stripe trigger invoice.payment_failed
```

Vérifier dans les logs du serveur dev que chaque événement retourne `200`. Puis tester le Review Focus #3 :

```bash
curl -X POST http://localhost:3000/api/webhooks/stripe -d '{"type":"ping"}'
```

Expected: `400` (pas de header `stripe-signature`), et aucune ligne `agences` modifiée.

- [ ] **Step 7: Commit**

```bash
git add src/lib/stripe-webhook-mapper.ts src/lib/__tests__/stripe-webhook-mapper.test.ts "src/app/api/webhooks/stripe/route.ts"
git commit -m "feat(billing): ajoute le webhook Stripe et son mapping d'événements"
```

---

### Tâche 10 : Page et formulaire d'inscription

**Files:**
- Create: `src/app/signup/page.tsx`
- Create: `src/components/signup-form.tsx`
- Modify: `src/proxy.ts`

**Interfaces:**
- Produces: route publique `/signup`, composant `<SignupForm />` qui poste vers la server action `signup` (Tâche 11 — le composant l'importe mais la Tâche 11 doit être faite avant que le formulaire soit fonctionnel).

- [ ] **Step 1: Rendre `/signup` public**

Dans `src/proxy.ts`, modifier :

```ts
const PUBLIC_PATHS = ["/", "/login", "/signup", "/auth/callback", "/demo"];
```

- [ ] **Step 2: Créer le formulaire d'inscription**

```tsx
// src/components/signup-form.tsx
"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { signup } from "@/app/signup/actions";

const ERROR_MESSAGES: Record<string, string> = {
  invalid_form: "Merci de remplir tous les champs et de choisir un palier.",
  signup_failed: "Impossible de créer le compte. Vérifiez votre email.",
  agence_creation_failed: "Erreur lors de la création de l'agence. Réessayez.",
  user_creation_failed: "Erreur lors de la création du profil. Réessayez.",
  checkout_failed: "Impossible d'initier le paiement. Réessayez.",
};

export default function SignupForm() {
  const searchParams = useSearchParams();
  const errorCode = searchParams.get("error");
  const [plan, setPlan] = useState<"starter" | "pro">("starter");
  const [submitting, setSubmitting] = useState(false);

  return (
    <form
      action={signup}
      onSubmit={() => setSubmitting(true)}
      className="space-y-4"
    >
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-[#CCC]">Nom de l'agence</span>
        <input
          type="text"
          name="nom_agence"
          required
          placeholder="Immosignaux Courtage"
          className="w-full rounded-xl border border-[#272727] bg-[#1C1C1C] px-4 py-3 text-sm text-[#F0F0F0] outline-none transition placeholder:text-[#555] focus:border-[#C9A84C]"
        />
      </label>

      <label className="block">
        <span className="mb-2 block text-sm font-medium text-[#CCC]">Adresse email</span>
        <input
          type="email"
          name="email"
          required
          placeholder="vous@agence.ca"
          className="w-full rounded-xl border border-[#272727] bg-[#1C1C1C] px-4 py-3 text-sm text-[#F0F0F0] outline-none transition placeholder:text-[#555] focus:border-[#C9A84C]"
        />
      </label>

      <label className="block">
        <span className="mb-2 block text-sm font-medium text-[#CCC]">Mot de passe</span>
        <input
          type="password"
          name="password"
          required
          minLength={8}
          placeholder="••••••••"
          className="w-full rounded-xl border border-[#272727] bg-[#1C1C1C] px-4 py-3 text-sm text-[#F0F0F0] outline-none transition placeholder:text-[#555] focus:border-[#C9A84C]"
        />
      </label>

      <div>
        <span className="mb-2 block text-sm font-medium text-[#CCC]">Palier d'abonnement</span>
        <div className="grid grid-cols-2 gap-3">
          {(["starter", "pro"] as const).map((p) => (
            <label
              key={p}
              className={`cursor-pointer rounded-xl border px-4 py-3 text-sm transition ${
                plan === p ? "border-[#C9A84C] bg-[#C9A84C]/10 text-[#F0F0F0]" : "border-[#272727] bg-[#1C1C1C] text-[#777]"
              }`}
            >
              <input
                type="radio"
                name="plan"
                value={p}
                checked={plan === p}
                onChange={() => setPlan(p)}
                className="sr-only"
              />
              <p className="font-semibold">{p === "starter" ? "Starter" : "Pro"}</p>
              <p className="mt-1 text-xs opacity-80">
                {p === "starter" ? "49 $/mois · 3 zones" : "99 $/mois · zones illimitées"}
              </p>
            </label>
          ))}
        </div>
      </div>

      <p className="text-xs text-[#555]">
        Essai gratuit de 10 jours. Carte de crédit requise, aucun débit avant la fin de l'essai.
      </p>

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-xl bg-[#C9A84C] px-4 py-3 text-sm font-semibold text-black transition hover:bg-[#E5C97A] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Création du compte…" : "Commencer l'essai gratuit"}
      </button>

      {errorCode && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {ERROR_MESSAGES[errorCode] ?? "Une erreur est survenue. Réessayez."}
        </div>
      )}
    </form>
  );
}
```

- [ ] **Step 3: Créer la page d'inscription**

```tsx
// src/app/signup/page.tsx
import Link from "next/link";
import { Suspense } from "react";
import SignupForm from "@/components/signup-form";

export default function SignupPage() {
  return (
    <main
      className="min-h-screen text-[#F0F0F0]"
      style={{ background: "radial-gradient(ellipse 80% 60% at 50% 40%, rgba(201,168,76,0.07) 0%, transparent 70%), #0C0C0C" }}
    >
      <div className="mx-auto grid min-h-screen max-w-7xl lg:grid-cols-2">
        <section className="hidden border-r border-[#272727] lg:flex lg:flex-col lg:justify-between lg:p-12">
          <div>
            <div className="flex items-center gap-3 mb-8">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-xl text-base font-bold text-black"
                style={{ background: "linear-gradient(135deg, #C9A84C, #A07830)" }}
              >
                IS
              </div>
              <span className="text-lg font-semibold tracking-tight text-[#F0F0F0]">Immosignaux</span>
            </div>

            <h2 className="text-3xl font-bold leading-tight text-[#F0F0F0]">
              Trouvez vos mandats.<br />
              <span style={{ color: "#C9A84C" }}>Avant tout le monde.</span>
            </h2>
            <p className="mt-4 max-w-sm text-sm leading-6 text-[#777]">
              Détectez les propriétaires les plus susceptibles de vendre grâce aux données officielles du gouvernement du Québec.
            </p>
          </div>
        </section>

        <section className="flex items-center justify-center px-4 py-10 sm:px-6 lg:px-12">
          <div className="w-full max-w-md rounded-3xl border border-[#272727] bg-[#141414] p-8 shadow-2xl">
            <h1 className="text-2xl font-bold tracking-tight text-[#F0F0F0]">Créer un compte</h1>
            <p className="mt-2 text-sm text-[#777]">Essai gratuit de 10 jours, sans engagement.</p>

            <div className="mt-8">
              <Suspense fallback={<div className="text-sm text-[#777]">Chargement…</div>}>
                <SignupForm />
              </Suspense>
            </div>

            <div className="mt-6 border-t border-[#272727] pt-5">
              <p className="text-xs text-[#555]">
                Déjà un compte ?{" "}
                <Link href="/login" className="text-[#C9A84C] underline underline-offset-2">
                  Se connecter
                </Link>
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
```

- [ ] **Step 4: Vérification manuelle**

Run: `npm run dev`, visiter `http://localhost:3000/signup` sans être connecté.
Expected: la page s'affiche (pas de redirection vers `/login`), le formulaire montre les deux paliers, soumettre un formulaire vide affiche les erreurs de validation HTML natives (champs `required`).

- [ ] **Step 5: Commit**

```bash
git add src/app/signup/page.tsx src/components/signup-form.tsx src/proxy.ts
git commit -m "feat(signup): ajoute la page et le formulaire d'inscription publics"
```

---

### Tâche 11 : Server action d'inscription

**Files:**
- Create: `src/app/signup/actions.ts`

**Interfaces:**
- Consumes: `createClient`, `createServiceClient` (`@/lib/supabase/server`), `getPlanConfig`/`isValidPlan` (Tâche 2), `buildCheckoutSessionParams`/`stripe` (Tâche 8)
- Produces: `signup(formData: FormData): Promise<never>` (server action — se termine toujours par un `redirect`, importée par `src/components/signup-form.tsx`)

- [ ] **Step 1: Schéma confirmé**

`agences(id, nom, code_postal, created_at)` et `users(id, agence_id, role)` — confirmé via l'API PostgREST le 2026-10-13 (voir avertissement de contexte). **`users` n'a pas de colonne `email`** : l'email vit uniquement dans `auth.users`, géré par Supabase Auth via `signUp()`. Le code ci-dessous n'insère donc que `id` et `agence_id` dans `users`.

- [ ] **Step 2: Écrire la server action**

```ts
// src/app/signup/actions.ts
"use server";

import { redirect } from "next/navigation";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getPlanConfig, isValidPlan } from "@/lib/plans";
import { stripe, buildCheckoutSessionParams } from "@/lib/stripe";

export async function signup(formData: FormData) {
  const nomAgence = String(formData.get("nom_agence") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const planInput = String(formData.get("plan") ?? "");

  if (!nomAgence || !email || !password || !isValidPlan(planInput)) {
    redirect("/signup?error=invalid_form");
  }

  const planConfig = getPlanConfig(planInput);

  const supabase = await createClient();
  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({ email, password });

  if (signUpError || !signUpData.user) {
    redirect(`/signup?error=signup_failed`);
  }

  const supabaseAdmin = createServiceClient();

  const { data: agence, error: agenceError } = await supabaseAdmin
    .from("agences")
    .insert({
      nom: nomAgence,
      plan: planInput,
      subscription_status: "trialing",
      trial_ends_at: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
      zone_limit: planConfig.zoneLimit,
    })
    .select("id")
    .single();

  if (agenceError || !agence) {
    redirect("/signup?error=agence_creation_failed");
  }

  const { error: userRowError } = await supabaseAdmin
    .from("users")
    .insert({ id: signUpData.user!.id, agence_id: agence!.id });

  if (userRowError) {
    redirect("/signup?error=user_creation_failed");
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL!;
  const session = await stripe.checkout.sessions.create(
    buildCheckoutSessionParams({
      plan: planInput,
      agenceId: agence!.id,
      customerEmail: email,
      siteUrl,
    })
  );

  if (!session.url) {
    redirect("/signup?error=checkout_failed");
  }

  redirect(session.url!);
}
```

- [ ] **Step 3: Vérification manuelle — parcours complet**

1. `npm run dev`, aller sur `/signup`, remplir le formulaire avec un email jamais utilisé, choisir Starter.
2. Soumettre → doit rediriger vers Stripe Checkout (mode test), avec la mention d'un essai de 10 jours et un champ carte obligatoire.
3. Entrer la carte de test Stripe `4242 4242 4242 4242`, n'importe quelle date future et CVC.
4. Après confirmation → doit rediriger vers `/dashboard?checkout=success`.
5. Dans Supabase Studio, vérifier que la ligne `agences` créée a `subscription_status = 'trialing'`, `zone_limit = 3`, `trial_ends_at` ≈ 10 jours dans le futur. Si `stripe listen` tournait en parallèle (Tâche 9), vérifier que `stripe_customer_id` et `stripe_subscription_id` ont bien été renseignés par le webhook.

- [ ] **Step 4: Vérification manuelle — Review Focus #2 (email déjà utilisé)**

Répéter l'inscription avec le **même email** qu'à l'étape précédente.
Expected: retour sur `/signup?error=signup_failed`, le formulaire affiche "Impossible de créer le compte. Vérifiez votre email." — pas de page cassée, pas de ligne `agences` orpheline créée.

- [ ] **Step 5: Commit**

```bash
git add src/app/signup/actions.ts
git commit -m "feat(signup): ajoute la server action de création de compte + Stripe Checkout"
```

---

### Tâche 12 : Appliquer la limite de zones à l'inscription

**Files:**
- Modify: `src/app/(app)/zones/page.tsx`

**Interfaces:**
- Consumes: `getAgenceBillingInfo` (Tâche 4), `isWriteAllowed`/`isZoneLimitReached` (Tâche 3)

- [ ] **Step 1: Brancher la vérification dans `addZone`**

Dans `src/app/(app)/zones/page.tsx`, ajouter l'import :

```tsx
import { redirect } from "next/navigation";
import { getCurrentAgenceId, getAgenceBillingInfo } from "@/lib/agence";
import { isWriteAllowed, isZoneLimitReached } from "@/lib/subscription";
```

(`redirect` est déjà importé depuis la Tâche 5 — ne pas dupliquer l'import.)

Remplacer `addZone` :

```tsx
async function addZone(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) return;

  const billing = await getAgenceBillingInfo(agenceId);
  if (!billing || !isWriteAllowed(billing.subscriptionStatus)) {
    redirect("/zones?error=subscription_inactive");
  }

  const supabaseAdmin = createServiceClient();

  const { count } = await supabaseAdmin
    .from("zones")
    .select("id", { count: "exact", head: true })
    .eq("agence_id", agenceId)
    .eq("actif", true);

  if (isZoneLimitReached(count ?? 0, billing!.zoneLimit)) {
    redirect("/zones?error=zone_limit_reached");
  }

  const code_postal = (formData.get("code_postal") as string ?? "").trim().toUpperCase() || null;
  const ville = (formData.get("ville") as string ?? "").trim() || null;
  const region = (formData.get("region_administrative") as string ?? "").trim();
  if (!region) return;

  await supabaseAdmin.from("zones").insert({
    agence_id: agenceId,
    code_postal,
    ville,
    region_administrative: region,
    actif: true,
  });

  revalidatePath("/zones");
}
```

(Les messages `zone_limit_reached` et `subscription_inactive` sont déjà affichés via `ERROR_MESSAGES` ajouté à la Tâche 5.)

- [ ] **Step 2: Vérification manuelle — Review Focus #1**

1. Avec un compte Starter (zone_limit = 3) fraîchement inscrit (Tâche 11), ajouter 3 zones actives.
2. Tenter d'ajouter une 4e zone.
3. Expected: redirection vers `/zones?error=zone_limit_reached`, bannière ambre "Limite de zones atteinte...", la 4e zone n'est PAS créée (vérifiable par le compteur "Zones actives" resté à 3).
4. Désactiver une des 3 zones (toggle), puis réessayer d'ajouter une zone → doit réussir (le compte ne tient que les zones `actif = true`).

- [ ] **Step 3: Commit**

```bash
git add "src/app/(app)/zones/page.tsx"
git commit -m "feat(billing): applique la limite de zones selon le palier"
```

---

### Tâche 13 : Lecture seule hors période payée + portail de facturation

**Files:**
- Modify: `src/app/(app)/zones/page.tsx` (`deleteZone`, `toggleZone`)
- Modify: `src/app/(app)/prospects/[id]/page.tsx` (`updateProspectStatus`, `updateProspectNotes`)
- Modify: `src/app/(app)/layout.tsx`

**Interfaces:**
- Consumes: `getCurrentAgenceId`/`getAgenceBillingInfo` (Tâche 4), `isWriteAllowed` (Tâche 3), `stripe` (Tâche 8)

- [ ] **Step 1: Bloquer `deleteZone` et `toggleZone` hors abonnement actif**

Dans `src/app/(app)/zones/page.tsx`, modifier `deleteZone` et `toggleZone` pour y ajouter la même garde qu'`addZone` :

```tsx
async function deleteZone(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) return;

  const billing = await getAgenceBillingInfo(agenceId);
  if (!billing || !isWriteAllowed(billing.subscriptionStatus)) {
    redirect("/zones?error=subscription_inactive");
  }

  const supabaseAdmin = createServiceClient();
  const id = formData.get("id") as string;
  if (!id) return;

  await supabaseAdmin.from("zones").delete().eq("id", id).eq("agence_id", agenceId);
  revalidatePath("/zones");
}

async function toggleZone(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) return;

  const billing = await getAgenceBillingInfo(agenceId);
  if (!billing || !isWriteAllowed(billing.subscriptionStatus)) {
    redirect("/zones?error=subscription_inactive");
  }

  const supabaseAdmin = createServiceClient();
  const id = formData.get("id") as string;
  const actif = formData.get("actif") === "true";
  if (!id) return;

  await supabaseAdmin.from("zones").update({ actif: !actif }).eq("id", id).eq("agence_id", agenceId);
  revalidatePath("/zones");
}
```

- [ ] **Step 2: Bloquer les écritures sur les prospects hors abonnement actif**

Dans `src/app/(app)/prospects/[id]/page.tsx`, ajouter l'import :

```tsx
import { getCurrentAgenceId, getAgenceBillingInfo } from "@/lib/agence";
import { isWriteAllowed } from "@/lib/subscription";
```

Modifier `updateProspectStatus` et `updateProspectNotes` :

```tsx
async function updateProspectStatus(formData: FormData) {
  "use server";
  const prospectId = String(formData.get("prospectId") ?? "");
  const nextStatus = String(formData.get("statut") ?? "");
  const allowed    = ["découvert", "contacté", "rdv", "mandat signé"];
  if (!prospectId || !allowed.includes(nextStatus)) return;

  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) return;

  const billing = await getAgenceBillingInfo(agenceId);
  if (!billing || !isWriteAllowed(billing.subscriptionStatus)) {
    redirect(`/prospects/${prospectId}?error=subscription_inactive`);
  }

  const { error } = await supabase.from("prospects").update({ statut: nextStatus }).eq("id", prospectId);
  if (error) redirect(`/prospects/${prospectId}?error=update_failed`);
  revalidatePath("/dashboard");
  revalidatePath("/prospects");
  revalidatePath(`/prospects/${prospectId}`);
}

async function updateProspectNotes(formData: FormData) {
  "use server";
  const prospectId = String(formData.get("prospectId") ?? "");
  const notes      = String(formData.get("notes") ?? "");
  if (!prospectId) return;

  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) return;

  const billing = await getAgenceBillingInfo(agenceId);
  if (!billing || !isWriteAllowed(billing.subscriptionStatus)) {
    redirect(`/prospects/${prospectId}?error=subscription_inactive`);
  }

  const { error } = await supabase.from("prospects").update({ notes }).eq("id", prospectId);
  if (error) redirect(`/prospects/${prospectId}?error=notes_failed`);
  revalidatePath(`/prospects/${prospectId}`);
}
```

Ajouter l'affichage de l'erreur : dans `ProspectDetailPage`, ajouter `searchParams` aux `PageProps` et afficher un bandeau si présent.

```tsx
type PageProps = { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> };

const ERROR_MESSAGES: Record<string, string> = {
  update_failed: "Impossible de mettre à jour le statut.",
  notes_failed: "Impossible d'enregistrer les notes.",
  subscription_inactive: "Votre abonnement n'est plus actif. Mettez à jour votre moyen de paiement pour continuer.",
};
```

Dans `ProspectDetailPage`, récupérer `const { error: errorCode } = await searchParams;` et afficher, juste après le breadcrumb :

```tsx
{errorCode && ERROR_MESSAGES[errorCode] && (
  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-400">
    {ERROR_MESSAGES[errorCode]}
  </div>
)}
```

- [ ] **Step 3: Bannière + portail de facturation dans le layout**

Dans `src/app/(app)/layout.tsx`, ajouter les imports :

```tsx
import { getCurrentAgenceId, getAgenceBillingInfo } from "@/lib/agence";
import { isWriteAllowed } from "@/lib/subscription";
import { stripe } from "@/lib/stripe";
```

Ajouter la server action et modifier `AppLayout` :

```tsx
async function openBillingPortal() {
  "use server";
  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) redirect("/login");

  const supabaseAdmin = createServiceClient();
  const { data: agence } = await supabaseAdmin
    .from("agences")
    .select("stripe_customer_id")
    .eq("id", agenceId)
    .single();

  if (!agence?.stripe_customer_id) redirect("/dashboard");

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL!;
  const portalSession = await stripe.billingPortal.sessions.create({
    customer: agence.stripe_customer_id,
    return_url: `${siteUrl}/dashboard`,
  });

  redirect(portalSession.url);
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const agenceId = await getCurrentAgenceId(supabase);
  const billing = agenceId ? await getAgenceBillingInfo(agenceId) : null;
  const showBillingBanner = billing !== null && !isWriteAllowed(billing.subscriptionStatus);

  return (
    <div className="min-h-screen bg-[#0C0C0C] text-[#F0F0F0]">
      {showBillingBanner && (
        <div className="flex items-center justify-center gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-400">
          <span>Votre abonnement n'est plus actif — accès en lecture seule.</span>
          <form action={openBillingPortal}>
            <button type="submit" className="underline underline-offset-2 hover:text-amber-300">
              Mettre à jour mon paiement
            </button>
          </form>
        </div>
      )}
      <div className="mx-auto flex min-h-screen max-w-[1600px]">
```

(Le reste du JSX de `AppLayout`, à partir de `{/* ── Sidebar ── */}`, reste inchangé — seule l'ouverture de la `div` racine change pour inclure la bannière avant le flex principal.)

- [ ] **Step 4: Vérification manuelle — Review Focus #5**

1. Dans Supabase Studio, mettre manuellement `subscription_status = 'past_due'` sur une agence de test.
2. Se connecter avec un compte de cette agence → la bannière ambre doit apparaître en haut de toutes les pages `(app)`.
3. Tenter d'ajouter une zone → redirection avec `error=subscription_inactive`, aucune zone créée.
4. Tenter de changer le statut d'un prospect → même blocage, bandeau affiché sur la fiche prospect.
5. Cliquer "Mettre à jour mon paiement" → doit rediriger vers le portail de facturation Stripe (mode test) pour le `stripe_customer_id` de cette agence.
6. Remettre `subscription_status = 'active'` → la bannière disparaît, les écritures fonctionnent de nouveau.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(app)/zones/page.tsx" "src/app/(app)/prospects/[id]/page.tsx" "src/app/(app)/layout.tsx"
git commit -m "feat(billing): bloque les écritures hors abonnement actif et ajoute le portail de facturation"
```

---

## Self-Review

**Couverture de la spec :** modèle de données (Tâche 7), flow d'inscription (Tâches 10-11), correction multi-tenant (Tâches 4-6), limite de zones (Tâche 12), webhooks (Tâche 9), lecture seule (Tâche 13). Tous les points de la spec ont une tâche.

**Placeholders :** aucun "TBD"/"TODO" dans le code livré ; les deux seules notes de vérification de schéma (Tâches 7 et 11) sont des étapes manuelles explicites nécessaires parce que la base Supabase n'était pas accessible pendant l'écriture du plan (voir avertissement de contexte), pas des approximations dans le code.

**Cohérence des types :** `Plan` (Tâche 2) utilisé identiquement dans `stripe.ts` (Tâche 8), `plans.ts`, et `signup/actions.ts` (Tâche 11). `SubscriptionStatus` (Tâche 3) utilisé identiquement dans `agence.ts` (Tâche 4) et partout où `isWriteAllowed` est appelé (Tâches 12, 13). Signature de `getZoneFilters` changée une seule fois (Tâche 5) et tous ses appelants mis à jour dans la même ou les tâches suivantes (6).

**Review Focus :** les 5 points listés en tête du plan sont chacun couverts par une vérification manuelle explicite dans la tâche propriétaire (#1 Tâche 12, #2 Tâche 11, #3 Tâche 9, #4 Tâche 6, #5 Tâche 13).
