import type { Tables, TablesInsert } from '@/db/database.types';
import { supabase } from '@/lib/supabase';

export type Cliente = Tables<'clientes'>;
export type DadosCliente = Pick<TablesInsert<'clientes'>, 'nome' | 'documento' | 'telefone' | 'cidade' | 'ativo' | 'forma_recebimento_id'>;

export async function listarClientes(): Promise<Cliente[]> {
  const { data, error } = await supabase.from('clientes').select('*').order('nome');
  if (error) throw error;
  return data;
}

/** Grava o cliente e devolve como ficou (a viagem usa o id do cliente recém-cadastrado). */
export async function salvarCliente(id: string | null, dados: DadosCliente): Promise<Cliente> {
  const { data, error } = id
    ? await supabase.from('clientes').update(dados).eq('id', id).select().single()
    : await supabase.from('clientes').insert(dados).select().single();
  if (error) throw error;
  return data;
}
