-- Endereço de entrega da viagem
--
-- O gestor informa no cadastro da viagem (texto livre: rua, número, bairro, referência) e o motorista
-- vê no app, porque é ele quem leva a carga até lá. Por isso entra também em viagens_do_motorista.

alter table public.viagens add column endereco_entrega text;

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
  endereco_entrega text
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
         v.endereco_entrega
  from public.viagens v
  where v.tenant_id = app.tenant_id()
    and v.motorista_id = app.motorista_id()
$$;

revoke all on function public.viagens_do_motorista() from public, anon;
grant execute on function public.viagens_do_motorista() to authenticated, service_role;
