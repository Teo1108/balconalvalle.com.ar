// Nombre del huésped separado de las notas del título del evento. El título
// completo queda debajo, en chico, cuando dice algo más.
import { nombreVisible } from '@/lib/facturacion/analisis';

export default function NombreHuesped({ titulo, sinNombre }: { titulo: string; sinNombre: string }) {
  const nombre = nombreVisible(titulo);
  if (!nombre) return <span className="text-valle-dark/50">{titulo || sinNombre}</span>;
  return (
    <>
      {nombre}
      {nombre !== titulo.trim() && <span className="block text-xs text-valle-dark/60">{titulo}</span>}
    </>
  );
}
