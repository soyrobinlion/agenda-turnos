// Prisma lanza el código P2002 cuando se viola una restricción de unicidad.
export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}
  
// La restricción anti-solape de turnos (appointment_no_overlap) es de tipo
// "exclusión" en PostgreSQL (código 23P01). Prisma no la tiene catalogada, así
// que se reconoce por el texto del error.
export function isExclusionViolation(error: unknown): boolean {
  let text = String(error);
  try {
    text += ` ${JSON.stringify(error)}`;
  } catch {
    // Si no se puede serializar, basta con el texto anterior.
  }
  if (typeof error === 'object' && error !== null && 'cause' in error) {
    text += ` ${String((error as { cause?: unknown }).cause)}`;
  }
  return text.includes('appointment_no_overlap') || text.includes('23P01');
}
