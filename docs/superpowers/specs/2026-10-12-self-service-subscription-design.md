# Inscription libre en self-service + abonnement — Design Spec

**Date :** 2026-10-12
**Projet :** Mandat Finder
**Portée :** Ouvrir l'accès à MandatFinder à n'importe quel courtier immobilier via inscription publique, avec abonnement payant (essai 10 jours, carte requise dès l'inscription). Corrige au passage un bug d'isolation multi-tenant existant.

---

## Contexte

MandatFinder est aujourd'hui accessible uniquement via des comptes créés manuellement. Il n'existe ni formulaire d'inscription publique, ni système de facturation. L'objectif est de permettre à n'importe quel courtier immobilier de créer un compte, choisir un palier d'abonnement, entrer sa carte de crédit, profiter d'un essai gratuit de 10 jours, puis être facturé automatiquement.

### Constat sur le multi-tenant existant

Le schéma Supabase est déjà conçu pour le multi-tenant : les tables `prospects` et `zones` ont du RLS scopé par `agence_id`, résolu via `select agence_id from users where id = auth.uid()` (voir `supabase/migrations/0001_init.sql` et `0002_fix_schema.sql`).

Cependant, le code applicatif contourne cette isolation. Dans `src/app/(app)/zones/page.tsx`, les server actions utilisent `createServiceClient()` (rôle service, bypass RLS) et résolvent l'agence avec :

```ts
const agence = await supa.from("agences").select("id").limit(1).single();
```

Ceci prend systématiquement la première agence de la base, peu importe l'utilisateur connecté. Avec un seul tenant, le bug est invisible ; avec plusieurs agences inscrites en self-service, chaque courtier modifierait les zones d'un autre au hasard. Cette correction fait partie du scope de ce chantier, pas un projet séparé.

---

## 1. Modèle de données

### Nouvelles colonnes sur `agences`

| Colonne | Type | Description |
|---|---|---|
| `stripe_customer_id` | text | ID client Stripe |
| `stripe_subscription_id` | text | ID abonnement Stripe |
| `plan` | text | `starter` \| `pro` |
| `subscription_status` | text | `trialing` \| `active` \| `past_due` \| `canceled` |
| `trial_ends_at` | timestamptz | Fin de la période d'essai (inscription + 10 jours) |
| `zone_limit` | integer, nullable | `3` pour starter, `null` (illimité) pour pro |

### Paliers

| Palier | Prix | Limite de zones |
|---|---|---|
| Starter | 49 $ CAD/mois | 3 zones actives |
| Pro | 99 $ CAD/mois | Illimité |

### Relation `users` → `agences`

Inchangée : `users.agence_id` référence `agences.id`. L'inscription crée la ligne `agences` avant la ligne `users`.

---

## 2. Flow d'inscription (`/signup`, page publique)

1. Formulaire : nom de l'agence, email, mot de passe, choix du palier (Starter/Pro)
2. Création du compte via Supabase Auth (`supabase.auth.signUp`)
3. Création de la ligne `agences` : `subscription_status = 'trialing'`, `trial_ends_at = now() + 10 jours`, `plan` et `zone_limit` selon le choix
4. Création de la ligne `users` liée (`agence_id`)
5. Création d'une session Stripe Checkout en mode `subscription` :
   - `trial_period_days: 10`
   - `payment_method_collection: 'always'` (carte obligatoire dès l'inscription, même pendant l'essai)
   - `metadata.agence_id` pour relier la session à l'agence lors du webhook
6. Redirection vers Stripe Checkout
7. Après configuration du paiement, Stripe redirige vers `/dashboard?checkout=success` ; la confirmation réelle de l'abonnement vient du webhook (étape 4), pas de ce redirect (le redirect est optimiste côté UX uniquement)

---

## 3. Correction du bug multi-tenant

Toutes les server actions qui résolvent l'agence via `createServiceClient()` + `.limit(1).single()` doivent être corrigées pour résoudre l'`agence_id` de l'utilisateur connecté, via le client authentifié (`createClient()`, respecte RLS) ou via une requête explicite `select agence_id from users where id = auth.uid()`.

Fichiers concernés identifiés à ce stade : `src/app/(app)/zones/page.tsx` (`addZone`, `deleteZone`, `toggleZone`). Le plan d'implémentation devra vérifier s'il existe d'autres occurrences du même pattern ailleurs dans `src/app/(app)/`.

---

## 4. Application des limites de zones

Avant l'insertion dans `addZone` : compter les zones actives de l'agence (`count(*) where agence_id = ... and actif = true`) et comparer à `agence.zone_limit` (si non-null). Si la limite est atteinte, l'action échoue et affiche un message invitant à passer au palier Pro, plutôt qu'un échec silencieux.

---

## 5. Webhooks Stripe

Route `POST /api/webhooks/stripe`, vérifie la signature Stripe. Écoute :

| Événement | Effet sur `agences` |
|---|---|
| `checkout.session.completed` | Enregistre `stripe_customer_id`, `stripe_subscription_id` |
| `customer.subscription.updated` | Met à jour `subscription_status`, `plan` |
| `customer.subscription.deleted` | `subscription_status = 'canceled'` |
| `invoice.payment_failed` | `subscription_status = 'past_due'` |

### Comportement selon le statut

- `trialing` / `active` : accès complet selon le palier
- `past_due` : accès en lecture seule (pas de nouvelle zone, pas d'export), bannière invitant à mettre à jour le moyen de paiement
- `canceled` : accès bloqué, redirection vers une page de réabonnement

---

## 6. Hors scope (YAGNI pour cette itération)

- Facturation annuelle
- Codes promo / coupons
- Changement de palier en libre-service (géré manuellement via le dashboard Stripe pour l'instant)
- Nouveau segment courtier hypothécaire (hors sujet, confusion initiale clarifiée en amont)

---

## 7. Tests

- Inscription complète (signup → Checkout → webhook → accès débloqué) via les clés de test Stripe
- Isolation multi-tenant : deux agences inscrites séparément ne doivent jamais voir ou modifier les zones/prospects l'une de l'autre
- Limite de zones : blocage à la 4e zone active pour un compte Starter
- Webhook `invoice.payment_failed` : passage en lecture seule vérifié sur une action d'écriture (`addZone`)
- Webhook `customer.subscription.deleted` : blocage d'accès vérifié
