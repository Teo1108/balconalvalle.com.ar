import PaginaDeCabana, { metadataCabana } from '@/components/cabana/pagina-cabana';
import { CABANA_1 } from '@/lib/paginas-cabanas';

export const metadata = metadataCabana(CABANA_1);

export default function Cabana1Page() {
  return <PaginaDeCabana pagina={CABANA_1} />;
}
