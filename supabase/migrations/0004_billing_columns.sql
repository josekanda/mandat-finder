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

update agences
  set subscription_status = 'active',
      plan = 'pro',
      zone_limit = null
  where subscription_status is null;
