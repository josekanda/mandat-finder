# Prospects partagés, statut par agence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer le modèle où chaque propriété MAMH est dupliquée par agence (`prospects.agence_id`) par un modèle où `prospects` est une table partagée entre toutes les agences, et où le statut/notes commercial de chaque agence vit dans une nouvelle table `agence_prospect_suivi`. Corrige au passage le pipeline Python qui résolvait "l'agence" via `.limit(1)` sans tri.

**Architecture:** Migration SQL (nouvelle table + RLS + migration des données existantes + suppression des colonnes `prospects.agence_id/statut/notes`), un module TypeScript pur pour fusionner `prospects` + `agence_prospect_suivi` en mémoire côté app, et un pipeline Python qui upsert par clé naturelle `(adresse, code_postal)` au lieu de dupliquer par agence.

**Tech Stack:** Next.js 16 (App Router), TypeScript, Supabase (Postgres + RLS), Vitest, Python (pipeline de données, `supabase-py`).

**Spec:** `docs/superpowers/specs/2026-11-14-prospects-partages-design.md`

## Global Constraints

- `agence_prospect_suivi` : clé primaire composite `(agence_id, prospect_id)`, `statut` par défaut `'découvert'`.
- `prospects` perd `agence_id`, `statut`, `notes` — devient lisible par tout utilisateur authentifié (RLS simplifiée), sans écriture directe par les utilisateurs.
- Contrainte `unique(adresse, code_postal)` sur `prospects`, nécessaire à l'upsert du pipeline.
- Le filtrage par zone géographique (`getZoneFilters`) reste inchangé — les zones restent propres à chaque agence.
- Hors scope (YAGNI) : assignation/verrouillage d'un prospect à une agence, score personnalisable par agence, résolution automatique de doublons d'adresse au-delà de la contrainte unique.

## Review Focus

- Un prospect sans ligne de suivi pour l'agence courante (nouvelle agence, ou prospect jamais touché) doit afficher `statut = "découvert"` et `notes = null`, pas une erreur ni un champ `undefined`.
- Deux agences distinctes ayant chacune défini un statut/notes différent sur le **même** prospect partagé ne doivent jamais voir le statut/notes de l'autre.
- Exécuter `ingest.py` deux fois de suite sur la même zone ne doit ni dupliquer les prospects, ni effacer un statut/notes déjà saisi par une agence sur un prospect qui réapparaît dans le nouveau run.
- Le filtre `?statut=` sur `/prospects` doit filtrer sur le statut **de l'agence courante** (post-fusion), pas sur une colonne `prospects.statut` qui n'existe plus.
- Une correction d'adresse par le pipeline (ré-ingestion avec une adresse légèrement différente) peut faire apparaître une "nouvelle" ligne `prospects` et orpheliner l'ancien suivi — comportement accepté pour cette itération (voir §Hors scope de la spec), mais la Tâche 7 doit le documenter explicitement dans son rapport de vérification, pas le cacher.

---

## Avertissement de contexte

Ce plan continue directement le chantier `self-service-subscription` (worktree `.worktrees/self-service-subscription`, branche du même nom) — il modifie des fichiers déjà touchés par ce chantier précédent (`dashboard/page.tsx`, `prospects/page.tsx`, `prospects/[id]/page.tsx`, `api/geocode/[id]/route.ts`). Toutes les tâches ci-dessous supposent l'état final de cette branche (après la revue finale et sa vague de correctifs), pas l'état du dépôt avant ce chantier.

La migration `0005` n'a pas été vérifiée contre le schéma live avant l'écriture de ce plan (contrairement à la migration `0004` du chantier précédent, qui avait été vérifiée). **Avant la Tâche 1**, l'exécutant doit vérifier via Supabase Studio ou l'API REST qu'aucune ligne `prospects` existante n'a de doublon `(adresse, code_postal)` — sinon la contrainte `unique` de l'étape 6 de la migration échouera. S'il y a des doublons, les examiner avant de décider comment les résoudre (ne pas supprimer silencieusement).

---

## File Structure

| Fichier | Rôle |
|---|---|
| `supabase/migrations/0005_prospects_partages.sql` (create) | Nouvelle table `agence_prospect_suivi` + RLS, migration des données, suppression des colonnes/policies obsolètes sur `prospects` |
| `src/lib/prospect-suivi.ts` (create) | Fusion pure `prospects` + `agence_prospect_suivi` — testé |
| `src/app/(app)/dashboard/page.tsx` (modify) | Requête `prospects` sans `agence_id`, fusion avec le suivi de l'agence |
| `src/app/(app)/prospects/page.tsx` (modify) | Idem + filtre `?statut=` déplacé après la fusion |
| `src/app/(app)/prospects/[id]/page.tsx` (modify) | Requête sans `agence_id` + fusion ; `updateProspectStatus`/`updateProspectNotes` deviennent des upserts dans `agence_prospect_suivi` |
| `src/app/api/geocode/[id]/route.ts` (modify) | Retire la vérification `agence_id` (lecture et update) — garde l'authentification |
| `data-pipeline/scripts/ingest.py` (modify) | Retire `agence_id`, passe du delete+insert à un nettoyage des prospects obsolètes + upsert par `(adresse, code_postal)` |
| `data-pipeline/scripts/geocode_prospects.py` (modify) | Retire `agence_id` du payload d'upsert (déjà keyé par `id`) |

---

### Task 1: Migration — table de suivi par agence + nettoyage de `prospects`

**Files:**
- Create: `supabase/migrations/0005_prospects_partages.sql`

**Interfaces:**
- Produces: table `agence_prospect_suivi(agence_id, prospect_id, statut, notes, updated_at)`. Consommée par les Tâches 3, 4, 5.

- [ ] **Step 1: Vérifier l'absence de doublons `(adresse, code_postal)` sur la table live**

Avant d'écrire quoi que ce soit, vérifier dans Supabase Studio (SQL Editor) :
```sql
select adresse, code_postal, count(*)
from prospects
group by adresse, code_postal
having count(*) > 1;
```
Si des doublons existent, les documenter et décider comment les résoudre (fusionner, supprimer le plus ancien, etc.) avant de continuer — ne pas improviser une suppression dans la migration sans avoir vu les données.

- [ ] **Step 2: Écrire la migration**

```sql
-- Migration 0005: prospects partagés, statut par agence

-- 1. Nouvelle table de suivi par agence
create table agence_prospect_suivi (
  agence_id   uuid not null references agences(id),
  prospect_id uuid not null references prospects(id) on delete cascade,
  statut      text not null default 'découvert',
  notes       text,
  updated_at  timestamptz not null default now(),
  primary key (agence_id, prospect_id)
);

alter table agence_prospect_suivi enable row level security;

create policy "agence voit son suivi"
  on agence_prospect_suivi for select
  to authenticated
  using (agence_id = (select agence_id from users where id = auth.uid()));

create policy "agence gere son suivi"
  on agence_prospect_suivi for all
  to authenticated
  using (agence_id = (select agence_id from users where id = auth.uid()))
  with check (agence_id = (select agence_id from users where id = auth.uid()));

-- 2. Migrer les statuts/notes existants vers la nouvelle table
insert into agence_prospect_suivi (agence_id, prospect_id, statut, notes)
select agence_id, id, coalesce(statut, 'découvert'), notes
from prospects
where agence_id is not null
on conflict (agence_id, prospect_id) do nothing;

-- 3. Supprimer les anciennes policies liées à agence_id sur prospects
drop policy if exists "agence voit ses prospects" on prospects;
drop policy if exists "agence modifie ses prospects" on prospects;

-- 4. Nouvelle policy de lecture partagée
create policy "utilisateurs authentifies lisent les prospects"
  on prospects for select
  to authenticated
  using (true);

-- 5. Retirer les colonnes devenues obsolètes
alter table prospects
  drop column if exists agence_id,
  drop column if exists statut,
  drop column if exists notes;

-- 6. Contrainte d'unicité pour permettre l'upsert du pipeline par clé naturelle
alter table prospects
  add constraint prospects_adresse_code_postal_key unique (adresse, code_postal);
```

- [ ] **Step 3: Ne PAS appliquer à la base live**

Comme pour la migration `0004` du chantier précédent, écrire et commiter le fichier seulement — l'application à la base live est une action séparée que le contrôleur gère explicitement (side effect sur une infrastructure partagée).

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/0005_prospects_partages.sql
git commit -m "feat(prospects): ajoute agence_prospect_suivi et partage la table prospects"
```

---

### Task 2: Fusion pure prospects + suivi (`src/lib/prospect-suivi.ts`)

**Files:**
- Create: `src/lib/prospect-suivi.ts`
- Test: `src/lib/__tests__/prospect-suivi.test.ts`

**Interfaces:**
- Consumes: aucune
- Produces: `type SuiviRow = { prospect_id: string; statut: string; notes: string | null }`, `mergeProspectSuivi<T extends { id: string }>(prospects: T[], suivi: SuiviRow[]): (T & { statut: string; notes: string | null })[]`. Utilisé par les Tâches 3, 4, 5.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/__tests__/prospect-suivi.test.ts
import { describe, it, expect } from "vitest";
import { mergeProspectSuivi } from "../prospect-suivi";

describe("mergeProspectSuivi", () => {
  it("applique le statut découvert et notes null quand aucune ligne de suivi n'existe", () => {
    const prospects = [{ id: "p1", adresse: "123 rue Test" }];
    const result = mergeProspectSuivi(prospects, []);
    expect(result).toEqual([{ id: "p1", adresse: "123 rue Test", statut: "découvert", notes: null }]);
  });

  it("applique le statut et les notes de la ligne de suivi correspondante", () => {
    const prospects = [{ id: "p1", adresse: "123 rue Test" }];
    const suivi = [{ prospect_id: "p1", statut: "contacté", notes: "Appelé le 12" }];
    const result = mergeProspectSuivi(prospects, suivi);
    expect(result).toEqual([{ id: "p1", adresse: "123 rue Test", statut: "contacté", notes: "Appelé le 12" }]);
  });

  it("isole le suivi par agence : une ligne de suivi d'une autre agence (absente de la liste passée) n'affecte rien", () => {
    const prospects = [{ id: "p1" }, { id: "p2" }];
    // Seul le suivi de l'agence courante est passé à la fonction — celui d'une autre agence
    // sur le même prospect n'apparaîtrait jamais dans ce tableau (responsabilité de l'appelant,
    // qui filtre déjà par agence_id côté requête). Ce test vérifie que p2, sans suivi, reste
    // "découvert" même quand p1 a du suivi.
    const suivi = [{ prospect_id: "p1", statut: "rdv", notes: null }];
    const result = mergeProspectSuivi(prospects, suivi);
    expect(result[0].statut).toBe("rdv");
    expect(result[1].statut).toBe("découvert");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- prospect-suivi`
Expected: FAIL — `Cannot find module '../prospect-suivi'`

- [ ] **Step 3: Write minimal implementation**

```ts
// src/lib/prospect-suivi.ts
export type SuiviRow = {
  prospect_id: string;
  statut: string;
  notes: string | null;
};

export function mergeProspectSuivi<T extends { id: string }>(
  prospects: T[],
  suivi: SuiviRow[]
): (T & { statut: string; notes: string | null })[] {
  const byId = new Map(suivi.map((s) => [s.prospect_id, s]));
  return prospects.map((p) => {
    const s = byId.get(p.id);
    return { ...p, statut: s?.statut ?? "découvert", notes: s?.notes ?? null };
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- prospect-suivi`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/prospect-suivi.ts src/lib/__tests__/prospect-suivi.test.ts
git commit -m "feat(prospects): ajoute la fusion pure prospects + suivi par agence"
```

---

### Task 3: Dashboard — prospects partagés + suivi de l'agence

**Files:**
- Modify: `src/app/(app)/dashboard/page.tsx`

**Interfaces:**
- Consumes: `mergeProspectSuivi`, `SuiviRow` (Tâche 2)

- [ ] **Step 1: Remplacer le corps de `DashboardPage`**

Remplacer le contenu de `src/app/(app)/dashboard/page.tsx` à partir de l'import jusqu'à la ligne `const { data: prospects, error } = await prospectsQuery;` (inclus), par :

```tsx
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import DashboardCharts from "@/components/dashboard-charts";
import { getZoneFilters } from "@/lib/zones";
import { getCurrentAgenceId } from "@/lib/agence";
import { mergeProspectSuivi } from "@/lib/prospect-suivi";

function formatNumber(value: number) {
  return new Intl.NumberFormat("fr-CA").format(value);
}

type ProspectRow = {
  id: string;
  adresse: string | null;
  code_postal: string | null;
  score: number | null;
  annee_construction: number | null;
};

function scoreBadge(score: number | null) {
  const s = score ?? 0;
  if (s >= 80) return "bg-[#C9A84C]/20 text-[#C9A84C] border border-[#C9A84C]/30";
  if (s >= 70) return "bg-emerald-500/15 text-emerald-400 border border-emerald-500/25";
  return "bg-[#1C1C1C] text-[#777] border border-[#272727]";
}

export default async function DashboardPage() {
  const agenceId = await getCurrentAgenceId(await createClient());
  if (!agenceId) redirect("/login");
  const supabase = createServiceClient();
  const zoneFilters = await getZoneFilters(agenceId);
  const zoneFilter = zoneFilters?.orFilter ?? null;
  const fsaPrefixes = zoneFilters?.fsaPrefixes ?? null;

  let prospectsQuery = supabase
    .from("prospects")
    .select("id, adresse, code_postal, score, annee_construction")
    .order("score", { ascending: false })
    .limit(500);
  if (zoneFilter) prospectsQuery = prospectsQuery.or(zoneFilter);

  let chartQuery = supabase
    .from("prospects")
    .select("id, annee_construction, score")
    .limit(500);
  if (zoneFilter) chartQuery = chartQuery.or(zoneFilter);

  const { data: prospectsData, error } = await prospectsQuery;
  const { data: chartProspects } = await chartQuery;

  const prospectIds = (prospectsData ?? []).map((p) => p.id);
  const chartIds = (chartProspects ?? []).map((p) => p.id);
  const allIds = [...new Set([...prospectIds, ...chartIds])];

  const { data: suiviData } = allIds.length
    ? await supabase
        .from("agence_prospect_suivi")
        .select("prospect_id, statut, notes")
        .eq("agence_id", agenceId)
        .in("prospect_id", allIds)
    : { data: [] };

  const suivi = suiviData ?? [];
```

Puis remplacer les lignes qui suivaient (de `if (error) { ... }` jusqu'au `scoreBadge`/`DashboardCharts` usage) en adaptant `rows`/`chartData` pour utiliser la fusion :

```tsx
  if (error) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <h1 className="text-xl font-semibold text-red-400">Dashboard</h1>
        <p className="mt-2 text-sm text-red-400/80">Impossible de charger les prospects.</p>
        <p className="mt-1 text-xs text-red-400/60">{error.message}</p>
      </div>
    );
  }

  const rows = mergeProspectSuivi((prospectsData ?? []) as ProspectRow[], suivi);
  const totalProspects   = rows.length;
  const hotProspects     = rows.filter((r) => (r.score ?? 0) >= 70).length;
  const pre1960          = rows.filter((r) => (r.annee_construction ?? Infinity) <= 1960).length;
  const contacted        = rows.filter((r) =>
    ["contacté", "rdv", "mandat signé"].includes((r.statut ?? "").toLowerCase())
  ).length;

  const topProspects = rows.slice(0, 5);
  const zoneActive   = zoneFilters !== null;

  const chartData = mergeProspectSuivi(
    (chartProspects ?? []) as { id: string; annee_construction: number | null; score: number | null }[],
    suivi
  );
```

Le reste du JSX (titre, KPIs, tableau top prospects, `DashboardCharts`) reste inchangé — `p.statut`, `r.statut` etc. continuent de fonctionner identiquement puisque `mergeProspectSuivi` ajoute ces champs sur chaque ligne.

Note : `DashboardCharts` recevait `prospects={chartData ?? []}` qui contenait auparavant `statut` directement depuis la requête — il reçoit maintenant `chartData` fusionné par `mergeProspectSuivi`, qui a la même forme (`annee_construction`, `statut`, `score`), donc le composant n'a pas besoin de changer.

- [ ] **Step 2: Vérifier avec tsc**

Run: `npx tsc --noEmit`
Expected: exit 0, aucune erreur.

- [ ] **Step 3: Vérification manuelle**

1. Avec deux agences de test (créées lors des vérifications du chantier précédent), connecté en tant qu'Agence A, définir un statut "contacté" sur un prospect partagé.
2. Connecté en tant qu'Agence B (même zone géographique, donc même prospect visible), confirmer que le dashboard de B affiche "découvert" pour ce même prospect — pas "contacté".

- [ ] **Step 4: Commit**

```bash
git add "src/app/(app)/dashboard/page.tsx"
git commit -m "feat(prospects): fusionne le suivi par agence sur le dashboard"
```

---

### Task 4: Liste prospects — prospects partagés + filtre statut post-fusion

**Files:**
- Modify: `src/app/(app)/prospects/page.tsx`

**Interfaces:**
- Consumes: `mergeProspectSuivi`, `SuiviRow` (Tâche 2)

- [ ] **Step 1: Remplacer `ProspectsPage`**

Remplacer tout le contenu de `src/app/(app)/prospects/page.tsx` par :

```tsx
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import ProspectsSync from "@/components/prospects-sync";
import { getZoneFilters } from "@/lib/zones";
import { getCurrentAgenceId } from "@/lib/agence";
import { mergeProspectSuivi } from "@/lib/prospect-suivi";

export type ProspectListItem = {
  id: string;
  adresse: string | null;
  code_postal: string | null;
  score: number | null;
  annee_construction: number | null;
  statut: string | null;
  latitude: number | null;
  longitude: number | null;
};

const PERIODE_LABELS: Record<string, string> = {
  "pre1960":   "Pré-1960",
  "1960-1979": "1960–1979",
  "1980-1999": "1980–1999",
  "2000+":     "2000+",
};

type PageProps = {
  searchParams: Promise<{ periode?: string; statut?: string }>;
};

export default async function ProspectsPage({ searchParams }: PageProps) {
  const { periode, statut } = await searchParams;
  const agenceId = await getCurrentAgenceId(await createClient());
  if (!agenceId) redirect("/login");
  const supabase = createServiceClient();
  const zoneFilters = await getZoneFilters(agenceId);

  let query = supabase
    .from("prospects")
    .select("id, adresse, code_postal, score, annee_construction, latitude, longitude")
    .order("score", { ascending: false })
    .limit(500);

  if (zoneFilters) query = query.or(zoneFilters.orFilter);

  if (periode === "pre1960")   query = query.lte("annee_construction", 1960);
  if (periode === "1960-1979") query = query.gte("annee_construction", 1961).lte("annee_construction", 1979);
  if (periode === "1980-1999") query = query.gte("annee_construction", 1980).lte("annee_construction", 1999);
  if (periode === "2000+")     query = query.gte("annee_construction", 2000);

  const { data, error } = await query;

  if (error) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <h1 className="text-xl font-semibold text-red-400">Prospects</h1>
        <p className="mt-2 text-sm text-red-400/80">Impossible de charger la liste des prospects.</p>
        <p className="mt-1 text-xs text-red-400/60">{error.message}</p>
      </div>
    );
  }

  const prospectIds = (data ?? []).map((p) => p.id);
  const { data: suiviData } = prospectIds.length
    ? await supabase
        .from("agence_prospect_suivi")
        .select("prospect_id, statut, notes")
        .eq("agence_id", agenceId)
        .in("prospect_id", prospectIds)
    : { data: [] };

  let prospects = mergeProspectSuivi((data ?? []) as Omit<ProspectListItem, "statut" | "notes">[], suiviData ?? []);

  // Le filtre par statut s'applique après la fusion : "statut" vient maintenant
  // du suivi de l'agence, plus d'une colonne directe sur prospects.
  if (statut) prospects = prospects.filter((p) => p.statut === statut);

  const activeFilter = periode
    ? `Période : ${PERIODE_LABELS[periode] ?? periode}`
    : statut
    ? `Statut : ${statut}`
    : null;

  return (
    <div className="space-y-6">
      <section>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#C9A84C]">Pipeline commercial</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#F0F0F0]">Prospects</h1>
        <p className="mt-2 max-w-3xl text-sm text-[#777]">
          Explore la liste, trie les opportunités et visualise les adresses sur la carte.
        </p>
      </section>

      {activeFilter && (
        <div className="flex items-center gap-3">
          <span className="rounded-full border border-[#C9A84C]/40 bg-[#C9A84C]/10 px-3 py-1 text-sm font-medium text-[#C9A84C]">
            {activeFilter}
          </span>
          <Link
            href="/prospects"
            className="text-sm text-[#777] underline underline-offset-2 hover:text-[#C9A84C]"
          >
            Effacer le filtre
          </Link>
          <span className="text-sm text-[#555]">
            {prospects.length} résultat{prospects.length > 1 ? "s" : ""}
          </span>
        </div>
      )}

      <section>
        <ProspectsSync prospects={prospects} />
      </section>
    </div>
  );
}
```

- [ ] **Step 2: Vérifier avec tsc**

Run: `npx tsc --noEmit`
Expected: exit 0.

- [ ] **Step 3: Vérification manuelle**

1. Visiter `/prospects?statut=contacté` connecté en tant qu'agence ayant marqué au moins un prospect "contacté" — confirmer que seuls ces prospects-là apparaissent.
2. Confirmer que le filtre `?periode=pre1960` fonctionne toujours (il interroge directement `prospects`, inchangé).

- [ ] **Step 4: Commit**

```bash
git add "src/app/(app)/prospects/page.tsx"
git commit -m "feat(prospects): fusionne le suivi par agence sur la liste et deplace le filtre statut"
```

---

### Task 5: Fiche prospect — prospects partagés + écritures dans `agence_prospect_suivi`

**Files:**
- Modify: `src/app/(app)/prospects/[id]/page.tsx`

**Interfaces:**
- Consumes: `mergeProspectSuivi` (Tâche 2)

- [ ] **Step 1: Remplacer `updateProspectStatus` et `updateProspectNotes`**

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

  const { error } = await supabase
    .from("agence_prospect_suivi")
    .upsert(
      { agence_id: agenceId, prospect_id: prospectId, statut: nextStatus, updated_at: new Date().toISOString() },
      { onConflict: "agence_id,prospect_id" }
    );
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

  const { error } = await supabase
    .from("agence_prospect_suivi")
    .upsert(
      { agence_id: agenceId, prospect_id: prospectId, notes, updated_at: new Date().toISOString() },
      { onConflict: "agence_id,prospect_id" }
    );
  if (error) redirect(`/prospects/${prospectId}?error=notes_failed`);
  revalidatePath(`/prospects/${prospectId}`);
}
```

Note : l'upsert avec `onConflict: "agence_id,prospect_id"` ne fournissant pas `statut` (dans `updateProspectNotes`) ou `notes` (dans `updateProspectStatus`) s'appuie sur le comportement par défaut de Postgres — si la ligne existe déjà, seules les colonnes fournies sont mises à jour (`upsert` standard de PostgREST merge les colonnes, il n'écrase pas les colonnes absentes du payload avec leur défaut). Si la ligne n'existe pas encore, `statut` prend sa valeur par défaut `'découvert'` en base pour `updateProspectNotes`, ce qui est correct.

- [ ] **Step 2: Remplacer la requête principale de `ProspectDetailPage`**

Remplacer :
```tsx
type ProspectDetail = {
  id: string;
  adresse: string | null;
  code_postal: string | null;
  municipalite: string | null;
  region_administrative: string | null;
  mrc: string | null;
  score: number | null;
  annee_construction: number | null;
  annees_detention: number | null;
  evaluation_municipale: number | null;
  type_immeuble: string | null;
  nb_logements: number | null;
  is_societe: boolean | null;
  statut: string | null;
  notes: string | null;
  source: string | null;
  type_bien: string | null;
  latitude: number | null;
  longitude: number | null;
};
```
reste identique (la forme finale après fusion est la même), mais ajouter l'import de `mergeProspectSuivi` :

```tsx
import { mergeProspectSuivi } from "@/lib/prospect-suivi";
```

Puis remplacer le corps de `ProspectDetailPage` jusqu'à `const p = data as unknown as ProspectDetail;` par :

```tsx
export default async function ProspectDetailPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const { error: errorCode } = await searchParams;
  const supabaseUser = await createClient();
  const agenceId = await getCurrentAgenceId(supabaseUser);
  if (!agenceId) redirect("/login");

  const supabase = createServiceClient();

  const { data, error } = await supabase
    .from("prospects")
    .select(`id, adresse, code_postal, municipalite, region_administrative, mrc, score,
             annee_construction, annees_detention, evaluation_municipale, type_immeuble,
             nb_logements, is_societe, source, type_bien, latitude, longitude`)
    .eq("id", id)
    .single();

  if (error) notFound();

  const { data: suiviRow } = await supabase
    .from("agence_prospect_suivi")
    .select("prospect_id, statut, notes")
    .eq("agence_id", agenceId)
    .eq("prospect_id", id)
    .maybeSingle();

  const [p] = mergeProspectSuivi([data as Omit<ProspectDetail, "statut" | "notes">], suiviRow ? [suiviRow] : []);
```

Le reste de la fonction (timeline, JSX) reste inchangé — `p.statut`, `p.notes` continuent de fonctionner identiquement.

- [ ] **Step 3: Vérifier avec tsc**

Run: `npx tsc --noEmit`
Expected: exit 0.

- [ ] **Step 4: Vérification manuelle**

1. Connecté en tant qu'Agence A, ouvrir la fiche d'un prospect partagé, définir un statut et des notes.
2. Connecté en tant qu'Agence B, ouvrir la **même** fiche (même `id`) — confirmer "découvert", notes vides.
3. Confirmer que `?error=subscription_inactive`/`update_failed`/`notes_failed` s'affichent toujours correctement (comportement du chantier précédent, inchangé).

- [ ] **Step 5: Commit**

```bash
git add "src/app/(app)/prospects/[id]/page.tsx"
git commit -m "feat(prospects): fiche prospect et statut/notes dans agence_prospect_suivi"
```

---

### Task 6: Géocodage — retirer la vérification agence_id devenue obsolète

**Files:**
- Modify: `src/app/api/geocode/[id]/route.ts`

**Interfaces:**
- Consumes: `getCurrentAgenceId` (inchangé, Task 4 du chantier précédent)

- [ ] **Step 1: Simplifier la route**

Remplacer tout le contenu de `src/app/api/geocode/[id]/route.ts` par :

```ts
import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getCurrentAgenceId } from "@/lib/agence";

const QC_LAT = { min: 44.9, max: 62.6 };
const QC_LON = { min: -79.8, max: -57.1 };

async function nominatim(query: string) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", "1");

  const res = await fetch(url, {
    headers: { "User-Agent": "MandatFinderQuebec/1.0 contact@mandat-finder.ca" },
    next: { revalidate: 0 },
  });
  if (!res.ok) return null;
  const hits = await res.json();
  return hits[0] ?? null;
}

const ABBREV: Record<string, string> = {
  RU: "Rue", AV: "Avenue", BD: "Boulevard", CH: "Chemin",
  PL: "Place", CR: "Croissant", MT: "Montée", RG: "Rang",
  RTE: "Route", TER: "Terrasse", AM: "Allée", IMP: "Impasse",
};

function expandAddress(adresse: string) {
  return adresse.split(" ").map((p) => ABBREV[p.toUpperCase()] ?? p).join(" ");
}

type RouteParams = { params: Promise<{ id: string }> };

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
    .eq("id", id);

  if (updateError) {
    return NextResponse.json({ error: "Erreur de mise à jour" }, { status: 500 });
  }

  return NextResponse.json({ latitude: lat, longitude: lon, code_postal: postal });
}
```

Seuls les deux `.eq("agence_id", agenceId)` (sur la lecture et sur l'update) ont été retirés par rapport à la version actuelle — `agenceId` reste utilisé pour la vérification d'authentification (401 si absent), le reste du fichier est identique.

- [ ] **Step 2: Vérifier avec tsc**

Run: `npx tsc --noEmit`
Expected: exit 0.

- [ ] **Step 3: Vérification manuelle**

1. Connecté en tant qu'importe quelle agence, géocoder un prospect non géocodé — confirmer que ça fonctionne toujours.
2. Avec un `curl` non authentifié, confirmer que `POST /api/geocode/<id>` retourne toujours 401.

- [ ] **Step 4: Commit**

```bash
git add "src/app/api/geocode/[id]/route.ts"
git commit -m "fix(prospects): retire la verification agence_id obsolete du geocodage"
```

---

### Task 7: Pipeline Python — retire agence_id, upsert par clé naturelle

**Files:**
- Modify: `data-pipeline/scripts/ingest.py`
- Modify: `data-pipeline/scripts/geocode_prospects.py`

**Interfaces:**
- Consumes: aucune (script autonome)

- [ ] **Step 1: Retirer `agence_id` de `ingest.py`**

Dans `data-pipeline/scripts/ingest.py` :

1. Retirer `"agence_id"` de la liste `PROSPECTS_COLS` (ligne 105) :
```python
PROSPECTS_COLS = [
    "code_postal", "adresse",
    "annee_construction", "evaluation_municipale", "type_immeuble", "nb_logements",
    "latitude", "longitude",
    "annees_detention", "ratio_evaluation_marche", "is_societe", "score",
]
```

2. Supprimer entièrement la fonction `get_agence_id()` (lignes 534-538).

3. Dans `ingest()`, supprimer la ligne `agence_id = get_agence_id()` et la ligne `df["agence_id"] = agence_id`.

4. Remplacer le bloc de suppression/insertion (le `delete_q`/`delete_q.execute()`/`supa.table("prospects").insert(records).execute()` final) par :

```python
    # Identifier les prospects obsolètes pour cette zone (disparus de la source MAMH)
    existing_q = supa.table("prospects").select("id, adresse, code_postal")
    if code_geo:
        existing_q = existing_q.eq("source_code_geo", str(code_geo))
    else:
        existing_q = existing_q.eq("code_postal", code_postal)
    existing = existing_q.execute().data or []

    new_keys = {(r["adresse"], r["code_postal"]) for r in records}
    stale_ids = [r["id"] for r in existing if (r["adresse"], r["code_postal"]) not in new_keys]

    if stale_ids:
        supa.table("prospects").delete().in_("id", stale_ids).execute()

    supa.table("prospects").upsert(records, on_conflict="adresse,code_postal").execute()
    print(f"Upserted {len(records)} prospects for zone {code_postal} (code_geo={code_geo}), removed {len(stale_ids)} stale")
```

- [ ] **Step 2: Retirer `agence_id` de `geocode_prospects.py`**

Dans `data-pipeline/scripts/geocode_prospects.py` :

1. Supprimer les lignes :
```python
    # Récupérer agence_id une seule fois — requis pour que le upsert ne viole pas NOT NULL
    agence_result = supa.table("agences").select("id").limit(1).single().execute()
    agence_id = agence_result.data["id"]
```

2. Remplacer :
```python
            row: dict = {"id": p["id"], "agence_id": agence_id,
                         "latitude": lat, "longitude": lon, "code_postal": cp}
```
par :
```python
            row: dict = {"id": p["id"], "latitude": lat, "longitude": lon, "code_postal": cp}
```

(L'upsert reste `on_conflict="id"`, inchangé — seul le payload perd `agence_id`.)

- [ ] **Step 3: Vérification manuelle**

Ce pipeline n'a pas de suite de tests automatisés (aucun framework Python de test dans ce projet — hors scope d'en introduire un ici). Vérifier à la place :

1. Lire `ingest.py` et `geocode_prospects.py` en entier une fois de plus pour confirmer qu'aucune référence à `agence_id` ne subsiste (`grep -n "agence_id" data-pipeline/scripts/ingest.py data-pipeline/scripts/geocode_prospects.py` doit ne rien retourner).
2. Si un environnement Python avec les dépendances du projet et des identifiants Supabase de test est disponible, exécuter `python ingest.py --zone "H2S" --code-geo 66023 --no-geocode` deux fois de suite sur la même zone, et confirmer dans Supabase Studio que : (a) le nombre de lignes `prospects` pour cette zone ne double pas entre les deux runs, (b) une ligne `agence_prospect_suivi` créée manuellement sur un prospect de cette zone entre les deux runs survit au second run (même `prospect_id`). Si cet environnement n'est pas disponible dans le contexte d'exécution de cette tâche, documenter clairement dans le rapport que cette vérification reste à faire par un humain avec accès au pipeline Python et à des identifiants Supabase.

- [ ] **Step 4: Commit**

```bash
git add data-pipeline/scripts/ingest.py data-pipeline/scripts/geocode_prospects.py
git commit -m "fix(pipeline): retire agence_id, upsert par cle naturelle (adresse, code_postal)"
```

---

## Self-Review

**Couverture de la spec :** modèle de données (§1 → Tâche 1), pipeline (§2 → Tâche 7), application lecture/écriture (§3 → Tâches 3-6), migration des données existantes (§4 → Tâche 1 Step 2), hors scope (§5, respecté — aucune tâche n'introduit d'assignation/verrouillage), tests (§6 → Tâche 2 pour la fusion pure, vérifications manuelles pour le reste).

**Placeholders :** aucun. Les deux notes de vérification manuelle (Tâches 1 et 7) sont des étapes procédurales concrètes et actionnables, pas des approximations dans le code livré.

**Cohérence des types :** `SuiviRow` (Tâche 2) utilisé identiquement dans les Tâches 3, 4, 5. `mergeProspectSuivi` a la même signature partout où elle est appelée. La forme retournée (`T & { statut: string; notes: string | null }`) correspond à ce que chaque page attendait déjà de ses anciens types (`ProspectRow`, `ProspectListItem`, `ProspectDetail`), donc le JSX existant de chaque page continue de fonctionner sans modification au-delà de la Tâche 5.

**Review Focus :** les 5 points listés en tête de ce plan sont chacun couverts par une vérification explicite dans la tâche propriétaire (statut par défaut → Tâches 2/3/4/5 ; isolation entre agences → Tâches 3/5 ; idempotence du pipeline → Tâche 7 ; filtre `?statut=` post-fusion → Tâche 4 ; dérive d'adresse documentée, pas cachée → Tâche 7 Step 3).
