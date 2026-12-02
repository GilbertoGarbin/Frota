-- Excluir viagem com tudo o que é dela
--
-- Antes só dava para excluir viagem programada (sem lançamentos): os lançamentos prendiam a viagem.
-- Agora excluir_viagem apaga a viagem e tudo ligado a ela, numa transação só:
--   abastecimentos, despesas, complementos (carga extra), paradas, documentos, recebimentos e
--   pagamentos (estes dois saem junto pela FK). Manutenção ligada à viagem fica, sem a ligação.
--   Devolve os caminhos das fotos/arquivos para o app apagar do Storage.
-- Permissão: viagem programada → gestor ou admin; em andamento ou finalizada → só o admin.
-- A mesma regra vale para o delete direto na tabela (trigger), para ninguém passar por fora.

create function app.viagem_pode_excluir() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- só vale para quem entra pelo app (migrations e service_role não têm usuário)
  if auth.uid() is not null and old.status <> 'programada' and not app.eh_admin() then
    raise exception 'Só o administrador pode excluir uma viagem já iniciada' using errcode = '42501';
  end if;
  return old;
end;
$$;

create trigger viagens_pode_excluir before delete on public.viagens
  for each row execute function app.viagem_pode_excluir();

create function public.excluir_viagem(p_viagem_id uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  v public.viagens%rowtype;
  v_arquivos text[];
begin
  if not app.eh_gestor() then
    raise exception 'Apenas o gestor exclui viagens' using errcode = '42501';
  end if;
  select * into v from public.viagens where id = p_viagem_id and tenant_id = app.tenant_id();
  if v.id is null then
    raise exception 'Viagem não encontrada' using errcode = 'P0002';
  end if;
  if v.status <> 'programada' and not app.eh_admin() then
    raise exception 'Só o administrador pode excluir uma viagem já iniciada' using errcode = '42501';
  end if;

  select coalesce(array_agg(distinct x.caminho), '{}') into v_arquivos
  from (
    select arquivo_path as caminho from public.documentos where viagem_id = v.id
    union all select comprovante_path from public.abastecimentos where viagem_id = v.id
    union all select comprovante_path from public.despesas where viagem_id = v.id
    union all select comprovante_path from public.complementos where viagem_id = v.id
  ) x
  where x.caminho is not null and x.caminho <> '';

  update public.manutencoes set viagem_id = null where viagem_id = v.id;
  delete from public.documentos where viagem_id = v.id;
  delete from public.paradas where viagem_id = v.id;
  delete from public.complementos where viagem_id = v.id;
  delete from public.despesas where viagem_id = v.id;
  delete from public.abastecimentos where viagem_id = v.id;
  delete from public.viagens where id = v.id; -- recebimentos e pagamentos saem junto

  -- o caminhão ficou com o km final desta viagem: volta para o maior km que sobrou
  if v.status = 'finalizada' and v.km_final is not null then
    update public.veiculos ve
    set km_atual = greatest(
      coalesce(v.km_inicial, 0),
      coalesce((select max(x.km_final) from public.viagens x
                where x.veiculo_id = ve.id and x.status = 'finalizada'), 0),
      coalesce((select max(a.km) from public.abastecimentos a where a.veiculo_id = ve.id), 0),
      coalesce((select max(m.km) from public.manutencoes m where m.veiculo_id = ve.id), 0)
    )
    where ve.id = v.veiculo_id and ve.km_atual = v.km_final;
  end if;

  return v_arquivos;
end;
$$;

revoke all on function public.excluir_viagem(uuid) from public, anon;
grant execute on function public.excluir_viagem(uuid) to authenticated;
