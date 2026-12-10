import { useEffect, useMemo, useState } from 'react';

import type { ItemSugestao } from '@/components/ui/campo-sugestao';
import CIDADES from '@/constants/cidades.json';
import { listarCidadesUsadas } from '@/services/cidades.service';

const TODAS: ItemSugestao[] = CIDADES.map((c) => ({ chave: c, titulo: c }));
const DA_LISTA = new Set(CIDADES);

/**
 * Sugestões de cidade (lista do IBGE, "Cidade/UF") com as já usadas pela transportadora no topo,
 * da mais usada para a menos usada. Sem conexão, fica só a lista em ordem alfabética.
 */
export function useSugestoesCidade(): ItemSugestao[] {
  const [usadas, setUsadas] = useState<string[]>([]);
  useEffect(() => {
    let vigente = true;
    listarCidadesUsadas().then(
      (l) => {
        if (vigente) setUsadas(l.filter((c) => DA_LISTA.has(c)));
      },
      () => {},
    );
    return () => {
      vigente = false;
    };
  }, []);
  return useMemo(() => {
    if (usadas.length === 0) return TODAS;
    const primeiro = new Set(usadas);
    return [...usadas.map((c) => ({ chave: c, titulo: c })), ...TODAS.filter((c) => !primeiro.has(c.chave))];
  }, [usadas]);
}
