import PaginaDeCabana, { metadataCabana } from '@/components/cabana/pagina-cabana';
import { CABANA_2 } from '@/lib/paginas-cabanas';

export const metadata = metadataCabana(CABANA_2);

export default function Cabana2Page() {
  return <PaginaDeCabana pagina={CABANA_2} />;
}
