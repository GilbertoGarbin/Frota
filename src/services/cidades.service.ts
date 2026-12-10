import { supabase } from '@/lib/supabase';

/**
 * Cidades que a transportadora já usou (origem/destino das viagens e cidade dos clientes), da mais
 * usada para a menos usada. Serve para pôr essas cidades no topo das sugestões.
 */
export async function listarCidadesUsadas(): Promise<string[]> {
  const [viagens, clientes] = await Promise.all([
    supabase.from('viagens').select('origem, destino'),
    supabase.from('clientes').select('cidade'),
  ]);
  if (viagens.error) throw viagens.error;
  if (clientes.error) throw clientes.error;
  const vezes = new Map<string, number>();
  const contar = (cidade: string | null) => {
    const c = cidade?.trim();
    if (c) vezes.set(c, (vezes.get(c) ?? 0) + 1);
  };
  for (const v of viagens.data) {
    contar(v.origem);
    contar(v.destino);
  }
  for (const c of clientes.data) contar(c.cidade);
  return [...vezes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c);
}
