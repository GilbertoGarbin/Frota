-- Previsão de chegada da viagem
--
-- data_prevista (que já existia) é a previsão de SAÍDA; data_prevista_chegada (opcional) é a previsão
-- de chegada. A parcela do frete com base "entrega" vence:
--   * viagem finalizada          → a partir da chegada real (como antes)
--   * ainda não chegou, com previsão de chegada → a partir da previsão
--   * ainda não chegou, sem previsão           → sem vencimento ("Vence na entrega")
-- Antes, sem a chegada real, usava a data prevista de saída — uma data que não tinha a ver com a entrega.
-- O motorista vê a previsão no app (viagens_do_motorista).

alter table public.viagens add column data_prevista_chegada date;
alter table public.viagens add constraint viagens_chegada_depois_da_saida
  check (data_prevista_chegada is null or data_prevista_chegada >= data_prevista);

create or replace function app.base_da_viagem(v public.viagens, p_base text) returns date
language sql stable set search_path = '' as $$
  select case
    when p_base = 'saida' then coalesce(app.dia_local(v.iniciada_em), v.data_prevista)
    else coalesce(app.dia_local(v.data_hora_chegada), v.data_prevista_chegada)
  end
$$;

-- A previsão de chegada também refaz os vencimentos quando muda
create or replace function app.viagem_financeiro() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_motorista text;
begin
  if tg_op = 'UPDATE' and (old.valor_adiantamento, old.motorista_id, old.valor_frete_total, old.iniciada_em,
                           old.data_hora_chegada, old.data_prevista, old.forma_recebimento_id,
                           old.data_prevista_chegada)
     is not distinct from (new.valor_adiantamento, new.motorista_id, new.valor_frete_total, new.iniciada_em,
                           new.data_hora_chegada, new.data_prevista, new.forma_recebimento_id,
                           new.data_prevista_chegada) then
    return null;
  end if;
  if new.valor_adiantamento > 0 then
    select m.nome into v_motorista from public.motoristas m where m.id = new.motorista_id;
    insert into public.pagamentos
      (tenant_id, viagem_id, origem, descricao, favorecido, forma, valor, vencimento, pago_em)
    values
      (new.tenant_id, new.id, 'adiantamento', 'Adiantamento ao motorista', v_motorista, 'adiantamento',
       new.valor_adiantamento, coalesce(app.dia_local(new.iniciada_em), new.data_prevista), app.dia_local(new.iniciada_em))
    on conflict (viagem_id) where origem = 'adiantamento' do update
      set favorecido = excluded.favorecido,
          valor = case when public.pagamentos.valor_manual then public.pagamentos.valor else excluded.valor end,
          vencimento = case when public.pagamentos.vencimento_manual then public.pagamentos.vencimento else excluded.vencimento end,
          pago_em = coalesce(public.pagamentos.pago_em, excluded.pago_em);
  else
    delete from public.pagamentos where viagem_id = new.id and origem = 'adiantamento' and pago_em is null;
  end if;

  if (tg_op = 'INSERT' and new.forma_recebimento_id is not null)
     or (tg_op = 'UPDATE' and old.forma_recebimento_id is distinct from new.forma_recebimento_id) then
    perform app.gerar_parcelas_frete(new.id);
  elsif exists (select 1 from public.recebimentos where viagem_id = new.id) then
    perform app.recalcular_recebimentos(new.id);
  end if;
  return null;
end;
$$;

drop function public.viagens_do_motorista();

create function public.viagens_do_motorista()
returns table (
  id uuid,
  veiculo_id uuid,
  cliente text,
  carga text,
  origem text,
  destino text,
  data_prevista date,
  status text,
  forma_pagamento_frete text,
  km_inicial numeric,
  km_final numeric,
  valor_frete numeric,
  valor_frete_total numeric,
  comissao_percentual numeric,
  comissao_valor numeric,
  valor_adiantamento numeric,
  adiantamento_gasto numeric,
  adiantamento_saldo numeric,
  adiantamento_acertado boolean,
  gasto_proprio_bolso numeric,
  iniciada_em timestamptz,
  data_hora_chegada timestamptz,
  local_chegada text,
  observacoes text,
  observacoes_finais text,
  editavel boolean,
  atualizado_em timestamptz,
  exige_canhoto boolean,
  endereco_entrega text,
  data_prevista_chegada date
)
language sql stable security definer set search_path = '' as $$
  select v.id, v.veiculo_id, v.cliente, v.carga, v.origem, v.destino, v.data_prevista,
         v.status, v.forma_pagamento_frete, v.km_inicial, v.km_final,
         v.valor_frete, v.valor_frete_total, v.comissao_percentual, v.comissao_valor,
         v.valor_adiantamento, v.adiantamento_gasto, v.adiantamento_saldo,
         v.adiantamento_acertado, v.gasto_proprio_bolso,
         v.iniciada_em, v.data_hora_chegada, v.local_chegada,
         v.observacoes, v.observacoes_finais,
         v.status = 'programada' and v.criado_por = auth.uid(),
         v.atualizado_em,
         v.exige_canhoto,
         v.endereco_entrega,
         v.data_prevista_chegada
  from public.viagens v
  where v.tenant_id = app.tenant_id()
    and v.motorista_id = app.motorista_id()
$$;

revoke all on function public.viagens_do_motorista() from public, anon;
grant execute on function public.viagens_do_motorista() to authenticated, service_role;

-- Viagens ainda não finalizadas: a parcela da entrega passa a seguir a regra nova (fica sem
-- vencimento até ter previsão ou chegada). Recebidas e corrigidas à mão não mudam.
do $$
declare
  v_id uuid;
begin
  for v_id in
    select distinct r.viagem_id
    from public.recebimentos r
    join public.viagens v on v.id = r.viagem_id
    where v.data_hora_chegada is null and r.origem = 'frete' and r.base = 'entrega'
      and r.recebido_em is null and not r.vencimento_manual
  loop
    perform app.recalcular_recebimentos(v_id);
  end loop;
end;
$$;
