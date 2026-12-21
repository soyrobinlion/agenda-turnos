-- constraints.sql — reglas que Prisma no puede expresar en schema.prisma.
--
-- Cómo aplicarlo: pega TODO este contenido al final del migration.sql de la
-- migración "init" (creada con: npx prisma migrate dev --create-only --name init)
-- y después ejecuta: npx prisma migrate dev
-- Luego ejecuta de nuevo "npx prisma migrate dev" y comprueba que Prisma NO intenta
-- borrar la restricción anti-solape ni el índice único parcial. Hay un issue
-- abierto en Prisma sobre restricciones de exclusión. Si lo intenta, cancela.
--
-- NO lo ejecuté contra una base real (mi entorno no tiene PostgreSQL): pruébalo.
-- Verifica que tu versión de PostgreSQL soporte uuid en btree_gist.
-- Los nombres entre comillas siguen las convenciones por defecto de Prisma
-- (tablas en PascalCase, columnas en camelCase). Si usas @map/@@map, ajústalos.

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ───────── Turnos ─────────

ALTER TABLE "Appointment"
  ADD CONSTRAINT appointment_ends_after_starts
  CHECK ("endsAt" > "startsAt");

-- Un mismo profesional no puede tener dos turnos activos que se solapen.
-- Cancelados, completados y "no asistió" no bloquean horario.
ALTER TABLE "Appointment"
  ADD CONSTRAINT appointment_no_overlap
  EXCLUDE USING gist (
    "providerId" WITH =,
    tstzrange("startsAt", "endsAt") WITH &&
  )
  WHERE ("status" IN ('PENDING', 'CONFIRMED'));

-- ───────── Disponibilidad ─────────

ALTER TABLE "WorkingHours"
  ADD CONSTRAINT working_hours_valid
  CHECK (
    "dayOfWeek" BETWEEN 0 AND 6
    AND "startMinute" >= 0
    AND "endMinute" <= 1440
    AND "endMinute" > "startMinute"
  );

ALTER TABLE "TimeOff"
  ADD CONSTRAINT time_off_ends_after_starts
  CHECK ("endsAt" > "startsAt");

-- ───────── Negocios y servicios ─────────

ALTER TABLE "Business"
  ADD CONSTRAINT business_rules_valid
  CHECK (
    "slotIntervalMinutes" IN (15, 30, 60)
    AND "minNoticeMinutes" >= 0
    AND "maxAdvanceDays" BETWEEN 1 AND 365
    AND "cancellationWindowMinutes" >= 0
  );

ALTER TABLE "Service"
  ADD CONSTRAINT service_values_valid
  CHECK ("durationMinutes" > 0 AND ("price" IS NULL OR "price" >= 0));

-- Versión 1: un solo dueño por negocio.
CREATE UNIQUE INDEX business_member_single_owner_idx
  ON "BusinessMember" ("businessId")
  WHERE "role" = 'OWNER';

-- ───────── Membresía y pagos ─────────

ALTER TABLE "Subscription"
  ADD CONSTRAINT subscription_trial_days_range
  CHECK ("trialDays" BETWEEN 3 AND 7);

ALTER TABLE "Subscription"
  ADD CONSTRAINT subscription_failed_attempts_nonneg
  CHECK ("failedAttempts" >= 0);

ALTER TABLE "PlanPrice"
  ADD CONSTRAINT plan_price_positive
  CHECK ("amount" > 0);

ALTER TABLE "Payment"
  ADD CONSTRAINT payment_amounts_valid
  CHECK (
    "amount" > 0
    AND ("refundedAmount" IS NULL OR ("refundedAmount" >= 0 AND "refundedAmount" <= "amount"))
  );
