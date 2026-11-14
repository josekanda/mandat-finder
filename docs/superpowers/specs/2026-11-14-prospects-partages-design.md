# Prospects partagés, statut par agence — Design Spec

**Date :** 2026-11-14
**Projet :** Mandat Finder
**Branche :** `self-service-subscription` (continuation du chantier d'inscription self-service)
**Portée :** Remplacer le modèle actuel où chaque propriété MAMH est dupliquée une fois par agence (`prospects.agence_id`) par un modèle où les données de propriété sont partagées entre toutes les agences, et où seul le suivi commercial (statut, notes) est propre à chaque agence.

> **Amendement (2026-11-14, avant implémentation) :** cette spec approuvée proposait initialement `(adresse, code_postal)` comme clé naturelle pour l'upsert du pipeline. Vérification contre les données live (30 396 lignes) et la source XML MAMH réelle a montré que cette clé est invalide : les données MAMH contiennent une ligne par *unité d'évaluation*, pas par bâtiment (un immeuble de 44 logements partage une seule adresse civique sur 44 lignes). La clé a été remplacée par le matricule MAMH (`RL0104A-D`, présent dans la source XML), et `prospects.id` a été corrigé de `uuid` à `bigint` (type réel de la colonne). Le plan d'implémentation (`docs/superpowers/plans/2026-11-14-prospects-partages.md`) et son ledger documentent la correction complète ; cette spec n'est pas réécrite rétroactivement pour garder une trace de ce qui a été initialement approuvé.

---

## Contexte

Les données ingérées par le pipeline (rôle d'évaluation foncière MAMH) sont des données publiques gouvernementales — elles ne sont pas exclusives à une agence. Le modèle actuel duplique pourtant chaque propriété une fois par agence (`prospects.agence_id` NOT NULL), ce qui a deux conséquences problématiques maintenant que l'inscription self-service ouvre la plateforme à plusieurs agences :

1. **Duplication de données publiques** : la même propriété serait ré-ingérée et stockée séparément pour chaque agence qui couvre la même zone géographique.
2. **Pipeline destructif** : `data-pipeline/scripts/ingest.py` fait aujourd'hui un `DELETE` puis `INSERT` par zone géographique à chaque exécution, résolvant l'agence via `.limit(1)` (premier résultat trouvé, sans tri). Une fois plusieurs agences inscrites, ce pattern peut déplacer silencieusement les prospects d'une agence vers une autre, et les nouvelles agences ne reçoivent jamais de prospects (le pipeline ne cible qu'une seule agence).

Ce chantier corrige les deux en séparant la donnée de propriété (partagée) du suivi commercial (par agence), et en rendant le pipeline idempotent par identité stable de propriété plutôt que par agence.

---

## 1. Modèle de données

### Nouvelle table : `agence_prospect_suivi`

```sql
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
```

`statut` suit les mêmes valeurs qu'aujourd'hui : `découvert` (défaut), `contacté`, `rdv`, `mandat signé`.

### `prospects` devient une table partagée

- Colonnes supprimées : `agence_id`, `statut`, `notes` (après migration des données existantes, voir §4).
- Contrainte ajoutée : `unique (adresse, code_postal)` — nécessaire pour permettre au pipeline de faire un upsert idempotent par identité de propriété plutôt que par agence.
  - **Limite connue :** deux propriétés distinctes partageant la même adresse et le même code postal (rare — erreur de saisie MAMH, adresse ambiguë) fusionneraient en une seule ligne lors de l'upsert. Acceptable pour cette itération ; à surveiller si des cas réels apparaissent.
- RLS simplifiée : `select` pour tout utilisateur authentifié (plus de filtre par agence). Aucune policy `insert`/`update`/`delete` pour le rôle `authenticated` — seul le rôle `service_role` (pipeline, route de géocodage) écrit sur `prospects`.

### Anciennes policies à supprimer

Les policies `"agence voit ses prospects"` et `"agence modifie ses prospects"` de `supabase/migrations/0001_init.sql` référencent `prospects.agence_id`, qui n'existera plus — elles doivent être explicitement supprimées (`drop policy if exists`) avant la suppression de la colonne.

---

## 2. Pipeline Python (`data-pipeline/scripts/`)

### `ingest.py`

- Suppression de `get_agence_id()` et de toute référence à `agence_id` (colonne du DataFrame, filtre de delete).
- Le `DELETE` + `INSERT` par `agence_id`/`code_geo` est remplacé par un **upsert** sur la contrainte `(adresse, code_postal)` :
  ```python
  supa.table("prospects").upsert(records, on_conflict="adresse,code_postal").execute()
  ```
- Le nettoyage des prospects obsolètes pour une zone (propriétés qui n'existent plus dans la source) reste nécessaire mais change de forme : comparer les clés `(adresse, code_postal)` du nouveau run à celles déjà présentes pour la même `source_code_geo`, et supprimer celles qui ont disparu — plutôt qu'un `DELETE` inconditionnel par agence.

### `geocode_prospects.py`

- Suppression de la récupération d'`agence_id` (ligne 170-172) et de son inclusion dans le payload d'upsert (ligne 194) — l'upsert devient `{"id": p["id"], "latitude": ..., "longitude": ..., "code_postal": ...}`, sans `agence_id`.

---

## 3. Application (`src/`)

### Lecture (dashboard, liste, fiche prospect)

`dashboard/page.tsx`, `prospects/page.tsx`, `prospects/[id]/page.tsx` : la requête sur `prospects` ne filtre plus par `agence_id` — uniquement par zone géographique (`getZoneFilters`, inchangé). Une seconde requête, scopée par `agence_id`, récupère les lignes `agence_prospect_suivi` de l'agence courante pour les prospects affichés. Les deux résultats sont fusionnés en mémoire (par `prospect_id`) : un prospect sans ligne de suivi affiche `statut = "découvert"` et `notes = null` par défaut.

### Écriture (statut, notes)

`updateProspectStatus`/`updateProspectNotes` dans `prospects/[id]/page.tsx` deviennent des **upserts** dans `agence_prospect_suivi` (clé `(agence_id, prospect_id)`) plutôt que des `update` sur `prospects`. Les vérifications d'abonnement actif (`isWriteAllowed`, ajoutées dans la Tâche 13 du chantier précédent) restent inchangées — elles gardent le même rôle de blocage en lecture seule.

### Géocodage

`api/geocode/[id]/route.ts` : la donnée géocodée (latitude/longitude/code postal) est une correction factuelle sur une propriété partagée — elle bénéficie à toutes les agences qui la voient. La vérification `.eq("agence_id", agenceId)` ajoutée précédemment n'a plus de sens et est retirée ; la route garde uniquement la vérification d'authentification déjà en place (401 si non connecté) avant de permettre le géocodage de n'importe quel prospect existant.

---

## 4. Migration des données existantes

Avant de supprimer `prospects.agence_id`/`statut`/`notes`, la migration copie chaque ligne `prospects` ayant un `statut` non-défaut ou des `notes` non vides vers `agence_prospect_suivi`, en utilisant la valeur actuelle de `prospects.agence_id` comme `agence_id` :

```sql
insert into agence_prospect_suivi (agence_id, prospect_id, statut, notes)
select agence_id, id, coalesce(statut, 'découvert'), notes
from prospects
where agence_id is not null
on conflict (agence_id, prospect_id) do nothing;
```

Cette étape doit s'exécuter dans la même migration, avant les `alter table prospects drop column ...`, pour qu'aucune donnée ne soit perdue.

---

## 5. Hors scope (YAGNI pour cette itération)

- Pas de mécanisme d'« assignation » ou de verrouillage d'un prospect à une agence (plusieurs agences peuvent suivre la même propriété en parallèle, sans conflit — cohérent avec le caractère public de la donnée source).
- Pas de score personnalisable par agence — le score reste calculé une fois par le pipeline, partagé.
- Pas de résolution automatique des doublons d'adresse au-delà de la contrainte `unique(adresse, code_postal)`.

---

## 6. Tests

- Fonction pure de fusion `prospects` + `agence_prospect_suivi` (prospect sans ligne de suivi → statut "découvert", notes null ; prospect avec ligne de suivi → valeurs de la ligne) — testable unitairement.
- Vérification manuelle (live, comme pour le chantier précédent) : deux agences distinctes voient le même prospect partagé dans leurs zones respectives, chacune avec son propre statut/notes, sans interférence.
- Vérification manuelle du pipeline : deux exécutions successives d'`ingest.py` sur la même zone ne dupliquent pas les prospects et ne réinitialisent pas les statuts/notes déjà saisis par les agences.
