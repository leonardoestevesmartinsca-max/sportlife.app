BEGIN;

UPDATE sportlife_admin.plans
SET amount_cents=1990,
    promo_cents=490,
    interval_months=1,
    entitlements=CASE WHEN 'premium_access'=ANY(entitlements) THEN entitlements
      ELSE array_append(entitlements,'premium_access') END,
    version=version+1,
    updated_at=now()
WHERE key='premium';

COMMIT;
