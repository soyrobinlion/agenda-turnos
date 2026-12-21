-- seed.sql — datos iniciales: un solo plan con precio mensual y anual.
-- Ejecútalo con psql después de migrar. Requiere gen_random_uuid(), que es nativa
-- desde PostgreSQL 13 (en versiones anteriores, necesita la extensión pgcrypto).
-- Los precios son los que definiste: $29.999 COP al mes y $299.990 COP al año
-- (10 meses). Revísalos antes de lanzar.

INSERT INTO "Plan" ("id", "code", "name", "maxMembers", "isActive")
VALUES (gen_random_uuid(), 'standard', 'Plan único', 1, true)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "PlanPrice" ("id", "planId", "interval", "amount", "currency", "isActive")
SELECT gen_random_uuid(), p."id", 'MONTH'::"BillingInterval", 29999, 'COP', true
FROM "Plan" p
WHERE p."code" = 'standard'
ON CONFLICT ("planId", "interval", "currency") DO NOTHING;

INSERT INTO "PlanPrice" ("id", "planId", "interval", "amount", "currency", "isActive")
SELECT gen_random_uuid(), p."id", 'YEAR'::"BillingInterval", 299990, 'COP', true
FROM "Plan" p
WHERE p."code" = 'standard'
ON CONFLICT ("planId", "interval", "currency") DO NOTHING;
