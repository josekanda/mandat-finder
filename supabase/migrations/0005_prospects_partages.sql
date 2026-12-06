-- Migration 0005: prospects partagés, statut par agence

-- 1. Nouvelle table de suivi par agence
create table agence_prospect_suivi (
  agence_id   uuid not null references agences(id),
  prospect_id bigint not null references prospects(id) on delete cascade,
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
-- (certaines ont été créées directement en SQL hors des migrations suivies —
-- vérifiées en direct contre pg_policies avant d'écrire cette liste)
drop policy if exists "agence voit ses prospects" on prospects;
drop policy if exists "agence modifie ses prospects" on prospects;
drop policy if exists "users can insert prospects of their agency" on prospects;
drop policy if exists "users can read prospects of their agency" on prospects;
drop policy if exists "users can update prospects of their agency" on prospects;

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

-- 6. Nouvelle colonne matricule — clé naturelle stable (une ligne par unité d'évaluation MAMH)
alter table prospects
  add column if not exists matricule text;

-- Contrainte d'unicité simple (pas un index partiel) : PostgREST compile
-- on_conflict="matricule" en ON CONFLICT (matricule) sans clause WHERE, ce que
-- Postgres ne peut pas faire correspondre à un index partiel (erreur 42P10).
-- Les lignes existantes avec matricule IS NULL ne sont pas affectées : Postgres
-- traite les NULL comme distincts les uns des autres sous une contrainte unique.
alter table prospects add constraint prospects_matricule_key unique (matricule);
