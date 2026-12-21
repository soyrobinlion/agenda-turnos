-- verify.sql — comprueba que la base de datos quedó bien. No deja datos de prueba:
-- las pruebas corren dentro de una transacción que termina con ROLLBACK.
-- Ejecútalo DESPUÉS de migrar y de cargar seed.sql.
-- No pude ejecutarlo contra PostgreSQL (mi entorno no tiene): si algo falla,
-- copia el mensaje completo.

-- 1) Plan y precios cargados por seed.sql (esperado: MONTH 29999 y YEAR 299990).
SELECT p."code", pp."interval", pp."amount", pp."currency"
FROM "PlanPrice" pp
JOIN "Plan" p ON p."id" = pp."planId"
ORDER BY pp."interval";

-- 2) Reglas de la base de datos.
BEGIN;

DO $$
DECLARE
  v_user1    uuid := gen_random_uuid();
  v_user2    uuid := gen_random_uuid();
  v_business uuid := gen_random_uuid();
  v_member   uuid := gen_random_uuid();
  v_service  uuid := gen_random_uuid();
BEGIN
  INSERT INTO "User" ("id", "email", "passwordHash", "fullName", "updatedAt")
  VALUES (v_user1, 'prueba1@example.com', 'x', 'Prueba Uno', now()),
         (v_user2, 'prueba2@example.com', 'x', 'Prueba Dos', now());

  INSERT INTO "Business" ("id", "name", "slug", "timezone", "currency", "updatedAt")
  VALUES (v_business, 'Negocio de prueba', 'negocio-de-prueba', 'America/Bogota', 'COP', now());

  INSERT INTO "BusinessMember" ("id", "businessId", "userId", "role")
  VALUES (v_member, v_business, v_user1, 'OWNER');

  INSERT INTO "Service" ("id", "businessId", "name", "durationMinutes", "updatedAt")
  VALUES (v_service, v_business, 'Corte', 30, now());

  -- Turno base: 10:00 a 10:30
  INSERT INTO "Appointment"
    ("id", "businessId", "serviceId", "providerId", "clientId", "startsAt", "endsAt", "serviceName", "updatedAt")
  VALUES
    (gen_random_uuid(), v_business, v_service, v_member, v_user1,
     '2030-01-01 10:00:00+00', '2030-01-01 10:30:00+00', 'Corte', now());

  -- Prueba 1: un turno solapado (10:15 a 10:45) debe ser rechazado.
  BEGIN
    INSERT INTO "Appointment"
      ("id", "businessId", "serviceId", "providerId", "clientId", "startsAt", "endsAt", "serviceName", "updatedAt")
    VALUES
      (gen_random_uuid(), v_business, v_service, v_member, v_user1,
       '2030-01-01 10:15:00+00', '2030-01-01 10:45:00+00', 'Corte', now());
    RAISE EXCEPTION 'FALLO 1: se permitio un turno solapado';
  EXCEPTION WHEN exclusion_violation THEN
    RAISE NOTICE 'OK 1: el turno solapado fue rechazado';
  END;

  -- Prueba 2: un turno consecutivo (10:30 a 11:00) debe ser permitido.
  INSERT INTO "Appointment"
    ("id", "businessId", "serviceId", "providerId", "clientId", "startsAt", "endsAt", "serviceName", "updatedAt")
  VALUES
    (gen_random_uuid(), v_business, v_service, v_member, v_user1,
     '2030-01-01 10:30:00+00', '2030-01-01 11:00:00+00', 'Corte', now());
  RAISE NOTICE 'OK 2: el turno consecutivo fue permitido';

  -- Prueba 3: un turno CANCELADO en el mismo horario no bloquea nada.
  INSERT INTO "Appointment"
    ("id", "businessId", "serviceId", "providerId", "clientId", "startsAt", "endsAt", "status", "serviceName", "updatedAt")
  VALUES
    (gen_random_uuid(), v_business, v_service, v_member, v_user1,
     '2030-01-01 10:00:00+00', '2030-01-01 10:30:00+00', 'CANCELLED', 'Corte', now());
  RAISE NOTICE 'OK 3: un turno cancelado no bloquea el horario';

  -- Prueba 4: un segundo dueno en el mismo negocio debe ser rechazado.
  BEGIN
    INSERT INTO "BusinessMember" ("id", "businessId", "userId", "role")
    VALUES (gen_random_uuid(), v_business, v_user2, 'OWNER');
    RAISE EXCEPTION 'FALLO 4: se permitio un segundo dueno';
  EXCEPTION WHEN unique_violation THEN
    RAISE NOTICE 'OK 4: el segundo dueno fue rechazado';
  END;

  -- Prueba 5: una prueba gratis de 10 dias debe ser rechazada (permitido: 3 a 7).
  BEGIN
    INSERT INTO "Subscription" ("id", "businessId", "planId", "trialDays", "updatedAt")
    VALUES (gen_random_uuid(), v_business,
            (SELECT "id" FROM "Plan" WHERE "code" = 'standard'), 10, now());
    RAISE EXCEPTION 'FALLO 5: se permitio una prueba de 10 dias';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'OK 5: la prueba de 10 dias fue rechazada';
  END;
END $$;

ROLLBACK;
