-- Caminhão fora do custo geral
--
-- O custo geral da transportadora (contador, escritório…) é dividido igualmente entre os caminhões
-- ativos. Agora o gestor pode tirar um caminhão dessa divisão, a partir do mês atual: o custo geral
-- passa a ser dividido só entre os outros. Os meses anteriores não mudam.
--
--   * custo_geral_fora: períodos (por mês) em que o caminhão ficou fora da divisão
--       inicio = 1º dia do mês em que saiu; fim = último dia do último mês fora (nulo = continua fora)
--   * tirar_do_custo_geral / voltar_ao_custo_geral: valem sempre a partir do mês atual
--   * desempenho_por_veiculo divide o geral mês a mês, só entre quem participa naquele mês
--   * resumo_financeiro não muda: o custo geral da transportadora continua inteiro

create table public.custo_geral_fora (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default app.tenant_id() references public.tenants (id) on delete cascade,
  veiculo_id uuid not null,
  inicio date not null check (inicio = date_trunc('month', inicio)::date),
  fim date check (fim is null or fim >= inicio),
  criado_em timestamptz not null default now(),
  foreign key (tenant_id, veiculo_id) references public.veiculos (tenant_id, id) on delete cascade
);
create index custo_geral_fora_veiculo_idx on public.custo_geral_fora (veiculo_id, inicio);

-- leitura pelo gestor; gravação só pelas funções abaixo (que cuidam das datas)
revoke all on table public.custo_geral_fora from anon;
grant select on table public.custo_geral_fora to authenticated;
grant all on table public.custo_geral_fora to service_role;
alter table public.custo_geral_fora enable row level security;
create policy gestor_le on public.custo_geral_fora for select to authenticated
  using (tenant_id = (select app.tenant_id()) and (select app.eh_gestor()));

-- 1º dia do mês atual (horário de Brasília)
create function app.mes_atual() returns date
language sql stable set search_path = '' as $$
  select date_trunc('month', now() at time zone 'America/Sao_Paulo')::date
$$;

-- O caminhão está fora da divisão no mês?
create function app.fora_do_custo_geral(p_veiculo_id uuid, p_mes date) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.custo_geral_fora f
    where f.veiculo_id = p_veiculo_id and f.inicio <= p_mes and (f.fim is null or f.fim >= p_mes)
  )
$$;

create function public.tirar_do_custo_geral(p_veiculo_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_mes date := app.mes_atual();
  v_tenant uuid := app.tenant_id();
  v_ficam integer;
begin
  if not app.eh_gestor() then
    raise exception 'Apenas o gestor muda a divisão do custo geral' using errcode = '42501';
  end if;
  if not exists (select 1 from public.veiculos where id = p_veiculo_id and tenant_id = v_tenant) then
    raise exception 'Caminhão não encontrado' using errcode = 'P0002';
  end if;
  if app.fora_do_custo_geral(p_veiculo_id, v_mes) then
    return; -- já está fora
  end if;
  select count(*) into v_ficam
  from public.veiculos ve
  where ve.tenant_id = v_tenant and ve.status <> 'inativo' and ve.id <> p_veiculo_id
    and not app.fora_do_custo_geral(ve.id, v_mes);
  if v_ficam = 0 then
    raise exception 'Pelo menos um caminhão precisa ficar na divisão do custo geral' using errcode = '22023';
  end if;
  insert into public.custo_geral_fora (tenant_id, veiculo_id, inicio) values (v_tenant, p_veiculo_id, v_mes);
end;
$$;

create function public.voltar_ao_custo_geral(p_veiculo_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_mes date := app.mes_atual();
  f public.custo_geral_fora%rowtype;
begin
  if not app.eh_gestor() then
    raise exception 'Apenas o gestor muda a divisão do custo geral' using errcode = '42501';
  end if;
  select * into f from public.custo_geral_fora x
  where x.veiculo_id = p_veiculo_id and x.tenant_id = app.tenant_id()
    and x.inicio <= v_mes and (x.fim is null or x.fim >= v_mes);
  if f.id is null then
    return; -- já participa
  end if;
  if f.inicio = v_mes then
    delete from public.custo_geral_fora where id = f.id; -- saiu e voltou no mesmo mês
  else
    update public.custo_geral_fora set fim = v_mes - 1 where id = f.id; -- meses anteriores ficam fora
  end if;
end;
$$;

revoke all on function public.tirar_do_custo_geral(uuid) from public, anon;
revoke all on function public.voltar_ao_custo_geral(uuid) from public, anon;
grant execute on function public.tirar_do_custo_geral(uuid) to authenticated;
grant execute on function public.voltar_ao_custo_geral(uuid) to authenticated;

-- Tabela por placa: o custo geral de cada mês é dividido só entre os caminhões que participam nele
create or replace function public.desempenho_por_veiculo(p_inicio date, p_fim date)
returns table (
  veiculo_id uuid,
  placa text,
  modelo text,
  viagens integer,
  viagens_combustivel_estimado integer,
  km_rodado numeric,
  faturamento numeric,
  combustivel numeric,
  comissoes numeric,
  despesas numeric,
  manutencoes numeric,
  custos_fixos_proprios numeric,
  custos_fixos_rateados numeric,
  custos_fixos numeric,
  resultado_operacional numeric,
  resultado numeric,
  margem_percentual numeric,
  custo_fixo_por_km numeric
)
language sql stable set search_path = '' as $$
  with v as (
    select
      x.veiculo_id,
      count(*)::integer as viagens,
      (count(*) filter (where x.combustivel_status = 'estimado'))::integer as estimadas,
      sum(x.km_final - x.km_inicial) as km_rodado,
      sum(x.valor_frete_total) as faturamento,
      sum(coalesce(x.combustivel_valor, 0)) as combustivel,
      sum(x.comissao_valor) as comissoes,
      sum(x.total_despesas) as despesas
    from public.viagens x
    where x.status = 'finalizada' and app.data_chegada(x) between p_inicio and p_fim
    group by x.veiculo_id
  ),
  m as (
    select x.veiculo_id, sum(x.valor) as total
    from public.manutencoes x
    where x.data between p_inicio and p_fim
    group by x.veiculo_id
  ),
  meses as (
    select mes::date as mes
    from generate_series(
           date_trunc('month', p_inicio::timestamp),
           date_trunc('month', p_fim::timestamp),
           interval '1 month') as mes
  ),
  -- custos vigentes em cada mês do período (mesma regra do resumo_financeiro)
  vig as (
    select ms.mes, c.veiculo_id, c.valor_mensal
    from meses ms
    join public.custos_fixos c
      on date_trunc('month', c.inicio::timestamp) <= ms.mes
     and (c.fim is null or date_trunc('month', c.fim::timestamp) >= ms.mes)
  ),
  proprio as (
    select vig.veiculo_id, sum(vig.valor_mensal) as total
    from vig where vig.veiculo_id is not null
    group by vig.veiculo_id
  ),
  geral_mes as (
    select vig.mes, sum(vig.valor_mensal) as total
    from vig where vig.veiculo_id is null
    group by vig.mes
  ),
  -- quem divide o geral em cada mês: ativos que não estavam fora naquele mês
  participa as (
    select ms.mes, ve.id as veiculo_id
    from meses ms
    cross join public.veiculos ve
    where ve.status <> 'inativo'
      and not exists (
        select 1 from public.custo_geral_fora f
        where f.veiculo_id = ve.id and f.inicio <= ms.mes and (f.fim is null or f.fim >= ms.mes))
  ),
  n_mes as (
    select participa.mes, count(*) as n from participa group by participa.mes
  ),
  rateio as (
    select p.veiculo_id, sum(round(g.total / n.n, 2)) as valor
    from participa p
    join geral_mes g on g.mes = p.mes
    join n_mes n on n.mes = p.mes
    group by p.veiculo_id
  ),
  r as (
    select
      ve.id, ve.placa, ve.modelo,
      coalesce(v.viagens, 0) as viagens,
      coalesce(v.estimadas, 0) as estimadas,
      coalesce(v.km_rodado, 0) as km_rodado,
      coalesce(v.faturamento, 0) as faturamento,
      coalesce(v.combustivel, 0) as combustivel,
      coalesce(v.comissoes, 0) as comissoes,
      coalesce(v.despesas, 0) as despesas,
      coalesce(m.total, 0) as manutencoes,
      coalesce(p.total, 0) as fixo_proprio,
      coalesce(rt.valor, 0) as fixo_rateado
    from public.veiculos ve
    left join v on v.veiculo_id = ve.id
    left join m on m.veiculo_id = ve.id
    left join proprio p on p.veiculo_id = ve.id
    left join rateio rt on rt.veiculo_id = ve.id
    where ve.status <> 'inativo'
       or v.veiculo_id is not null or m.veiculo_id is not null or p.veiculo_id is not null
  ),
  t as (
    select r.*,
      r.fixo_proprio + r.fixo_rateado as fixo,
      r.faturamento - r.combustivel - r.comissoes - r.despesas - r.manutencoes as operacional
    from r
  )
  select
    t.id, t.placa, t.modelo, t.viagens, t.estimadas, t.km_rodado,
    t.faturamento, t.combustivel, t.comissoes, t.despesas, t.manutencoes,
    t.fixo_proprio, t.fixo_rateado, t.fixo,
    t.operacional,
    t.operacional - t.fixo,
    case when t.faturamento > 0 then round((t.operacional - t.fixo) * 100 / t.faturamento, 1) end,
    case when t.km_rodado > 0 then round(t.fixo / t.km_rodado, 2) end
  from t
  order by t.placa
$$;
