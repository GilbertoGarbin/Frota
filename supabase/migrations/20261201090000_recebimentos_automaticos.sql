-- Recebimentos do frete criados sozinhos: ao gravar a viagem com forma de recebimento (escolhida
-- ou herdada do cliente), as parcelas nascem na hora, sem o botão "Gerar recebimentos".
--   * viagem nova com forma            → cria as parcelas
--   * forma trocada                    → refaz as parcelas ainda não recebidas (as recebidas ficam)
--   * forma retirada                   → apaga as parcelas ainda não recebidas
--   * frete ou datas mudam             → recalcula valor e vencimento (como antes)
-- O botão continua na viagem como "Gerar de novo" (desfaz correções feitas à mão).

-- Miolo do gerar_recebimentos, sem a checagem de quem chama (usado pelo trigger da viagem)
create function app.gerar_parcelas_frete(p_viagem_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.viagens%rowtype;
  f public.formas_recebimento%rowtype;
  p jsonb;
  i integer := 0;
  n integer;
begin
  select * into v from public.viagens where id = p_viagem_id;
  if v.id is null then
    return;
  end if;

  delete from public.recebimentos
  where viagem_id = p_viagem_id and origem = 'frete' and recebido_em is null;

  if v.forma_recebimento_id is null then
    return;
  end if;
  select * into f from public.formas_recebimento where id = v.forma_recebimento_id;
  n := jsonb_array_length(f.parcelas);

  for p in select * from jsonb_array_elements(f.parcelas) loop
    i := i + 1;
    if exists (select 1 from public.recebimentos where viagem_id = p_viagem_id and origem = 'frete' and ordem = i) then
      continue; -- parcela já recebida
    end if;
    insert into public.recebimentos
      (tenant_id, viagem_id, origem, ordem, descricao, percentual, base, dias, tipo_dias, dia_semana, valor)
    values
      (v.tenant_id, p_viagem_id, 'frete', i,
       case when n = 1 then 'Frete' else format('Frete — parcela %s de %s', i, n) end,
       (p->>'percentual')::numeric, p->>'base', (p->>'dias')::int, p->>'tipo_dias',
       nullif(p->>'dia_semana', '')::smallint, 0);
  end loop;

  perform app.recalcular_recebimentos(p_viagem_id);
end;
$$;

-- Botão "Gerar de novo": mesma coisa, só para o gestor
create or replace function public.gerar_recebimentos(p_viagem_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.viagens%rowtype;
begin
  if not app.eh_gestor() then
    raise exception 'Apenas o gestor gera recebimentos' using errcode = '42501';
  end if;
  select * into v from public.viagens where id = p_viagem_id and tenant_id = app.tenant_id();
  if v.id is null then
    raise exception 'Viagem não encontrada' using errcode = 'P0002';
  end if;
  if v.forma_recebimento_id is null then
    raise exception 'Escolha a forma de recebimento da viagem antes de gerar' using errcode = '22023';
  end if;
  perform app.gerar_parcelas_frete(p_viagem_id);
end;
$$;

-- Viagem: adiantamento como pagamento e recebimentos acompanhando a viagem (agora também a forma)
create or replace function app.viagem_financeiro() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_motorista text;
begin
  if tg_op = 'UPDATE' and (old.valor_adiantamento, old.motorista_id, old.valor_frete_total, old.iniciada_em,
                           old.data_hora_chegada, old.data_prevista, old.forma_recebimento_id)
     is not distinct from (new.valor_adiantamento, new.motorista_id, new.valor_frete_total, new.iniciada_em,
                           new.data_hora_chegada, new.data_prevista, new.forma_recebimento_id) then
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
-- Viagens que já existem não são mexidas (vale só para viagens novas ou forma trocada).
