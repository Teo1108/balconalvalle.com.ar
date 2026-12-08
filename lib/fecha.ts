// Formato de fecha para mostrar en toda la web: dd/mm/aaaa (y mm/aaaa para un mes).
// Los datos se siguen guardando como AAAA-MM-DD; esto es solo para mostrar.
export function fechaAR(f: string | undefined | null): string {
  if (!f) return '';
  const dia = f.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (dia) return `${dia[3]}/${dia[2]}/${dia[1]}`;
  const mes = f.match(/^(\d{4})-(\d{2})$/);
  if (mes) return `${mes[2]}/${mes[1]}`;
  return f;
}
