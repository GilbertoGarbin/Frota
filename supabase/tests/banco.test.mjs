// Testa as migrations num Postgres embutido (PGlite), sem precisar do Supabase.
// Rodar: npm run test:db
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';

const pastaMigrations = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

// O que o Supabase já traz pronto e as migrations esperam encontrar
const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;

  create schema auth;
  create table auth.users (
    -- tipos iguais aos do Supabase (email é varchar(255) lá)
    id uuid primary key, email character varying(255), last_sign_in_at timestamptz, is_anonymous boolean not null default false
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
  $$;
  grant usage on schema auth to anon, authenticated, service_role;

  create schema storage;
  create table storage.buckets (
    id text primary key, name text, public boolean,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(), bucket_id text, name text
  );
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
  $$;
  grant usage on schema storage to authenticated;
  grant all on storage.objects to authenticated;
`;

const db = new PGlite();
await db.exec(SUPABASE_STUB);
for (const arquivo of readdirSync(pastaMigrations).filter((f) => f.endsWith('.sql')).sort()) {
  try {
    await db.exec(readFileSync(join(pastaMigrations, arquivo), 'utf8'));
  } catch (e) {
    throw new Error(`Migration ${arquivo} falhou: ${e.message}`);
  }
}

const q = async (sql, params = []) => (await db.query(sql, params)).rows;
const um = async (sql, params = []) => (await q(sql, params))[0];

// Executa fn como um usuário logado (papel authenticated + auth.uid())
async function como(uid, fn, papel = 'authenticated', anonimo = false) {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid ?? '']);
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [
    JSON.stringify({ sub: uid, is_anonymous: anonimo }),
  ]);
  await db.exec(`set role ${papel}`);
  try {
    return await fn();
  } finally {
    await db.exec('reset role');
    await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
    await db.query(`select set_config('request.jwt.claims', '', false)`);
  }
}
// Sessão anônima do Supabase Auth: é assim que o aparelho do motorista chega ao banco
const comoAparelho = (uid, fn) => como(uid, fn, 'authenticated', true);

const uuid = async () => (await um('select gen_random_uuid() as id')).id;

// --- Cenário base -----------------------------------------------------------
const gestorA = await uuid();
const gestorB = await uuid();
const loginM1 = await uuid();
const loginM2 = await uuid();
for (const id of [gestorA, gestorB, loginM1, loginM2]) {
  await db.query('insert into auth.users (id) values ($1)', [id]);
}

const tenantA = await como(gestorA, async () => (await um(`select criar_tenant('Transportes A') as id`)).id);
const tenantB = await como(gestorB, async () => (await um(`select criar_tenant('Transportes B') as id`)).id);

const novoVeiculo = (placa) =>
  como(gestorA, async () =>
    (await um(
      `insert into veiculos (placa, modelo, consumo_medio_informado) values ($1, 'Scania R450', 2.5) returning id`,
      [placa],
    )).id,
  );
const novoMotorista = (nome, cpf, veiculo) =>
  como(gestorA, async () =>
    (await um(
      `insert into motoristas (nome, cpf, veiculo_vinculado_id, comissao_percentual) values ($1, $2, $3, 10) returning id`,
      [nome, cpf, veiculo],
    )).id,
  );

const v1 = await novoVeiculo('AAA1A11');
const v2 = await novoVeiculo('BBB2B22');
const v3 = await novoVeiculo('CCC3C33');
const m1 = await novoMotorista('João', '11111111111', v1);
const m2 = await novoMotorista('Pedro', '22222222222', v2);

// Ativação do aparelho (será uma Edge Function com service_role): aqui direto, como dono do banco
await db.query(
  `insert into usuarios (id, tenant_id, papel, motorista_id) values ($1, $3, 'motorista', $4), ($2, $3, 'motorista', $5)`,
  [loginM1, loginM2, tenantA, m1, m2],
);

const viagemGestor = (id) => como(gestorA, () => um('select * from viagens where id = $1', [id]));
const viagemMotorista = (login, id) =>
  como(login, () => um('select * from viagens_do_motorista() where id = $1', [id]));
const programar = (motorista, veiculo, frete, adiantamento = 0) =>
  como(gestorA, async () =>
    (await um(
      `insert into viagens (motorista_id, veiculo_id, origem, destino, valor_frete, valor_adiantamento)
       values ($1, $2, 'Curitiba', 'Pato Branco', $3, $4) returning id`,
      [motorista, veiculo, frete, adiantamento],
    )).id,
  );
const anexarCanhoto = (login, viagem) =>
  como(login, () =>
    db.query(`insert into documentos (viagem_id, tipo, arquivo_path) values ($1, 'canhoto', 'x.jpg')`, [viagem]),
  );
// Viagem já finalizada, lançada direto pelo gestor
const viagemFinalizada = (motorista, veiculo, kmIni, kmFim) =>
  como(gestorA, async () =>
    (await um(
      `insert into viagens (motorista_id, veiculo_id, origem, destino, valor_frete, status, km_inicial, km_final)
       values ($1, $2, 'A', 'B', 1000, 'finalizada', $3, $4) returning id`,
      [motorista, veiculo, kmIni, kmFim],
    )).id,
  );
const abastecer = (veiculo, km, litros, preco, cheio, combustivel = 'diesel_s10') =>
  como(gestorA, () =>
    db.query(
      `insert into abastecimentos (veiculo_id, km, litros, preco_litro, tanque_cheio, forma_pagamento, combustivel)
       values ($1, $2, $3, $4, $5, 'cartao_empresa', $6)`,
      [veiculo, km, litros, preco, cheio, combustivel],
    ),
  );

let t1;
let t2;

// --- Testes -----------------------------------------------------------------

test('criar_tenant vincula o gestor e não deixa repetir', async () => {
  assert.notEqual(tenantA, tenantB);
  await assert.rejects(como(gestorA, () => q(`select criar_tenant('Outra')`)), /já pertence/);
});

test('viagem do motorista: totais, comissão e adiantamento em tempo real', async () => {
  await abastecer(v1, 1000, 200, 6, true); // âncora: primeiro tanque cheio
  t1 = await programar(m1, v1, 2000, 500);

  await como(loginM1, async () => {
    await q('select iniciar_viagem($1, 1000)', [t1]);
    await q('select iniciar_viagem($1, 9999)', [t1]); // reenvio da fila: não muda nada
    await q(`insert into despesas (viagem_id, categoria, valor, forma_pagamento, comprovante_path) values ($1, 'Alimentação', 100, 'adiantamento', 'c.jpg')`, [t1]);
    await q(`insert into despesas (viagem_id, categoria, valor, forma_pagamento, comprovante_path) values ($1, 'Pedágio', 50, 'proprio_bolso', 'c.jpg')`, [t1]);
    await q(`insert into complementos (viagem_id, valor, cliente_carga_adicional) values ($1, 800, 'Cliente X')`, [t1]);
  });

  const v = await viagemMotorista(loginM1, t1);
  assert.equal(v.status, 'em_andamento');
  assert.equal(Number(v.km_inicial), 1000);
  assert.equal(Number(v.valor_frete_total), 2800);
  assert.equal(Number(v.comissao_valor), 280);
  assert.equal(Number(v.adiantamento_gasto), 100);
  assert.equal(Number(v.adiantamento_saldo), 400);
  assert.ok(!('combustivel_valor' in v), 'motorista não vê combustível');
  assert.ok(!('resultado_operacional' in v), 'motorista não vê a margem');

  const comp = await como(gestorA, () => um('select * from complementos where viagem_id = $1', [t1]));
  assert.equal(comp.origem_lancamento, 'motorista');
  assert.equal(comp.tipo, 'carga_complementar');
  assert.equal(comp.tenant_id, tenantA);
});

test('endereço de entrega: o gestor grava e o motorista vê no app', async () => {
  const id = await programar(m1, v1, 1000);
  await como(gestorA, () => q('update viagens set endereco_entrega = $2 where id = $1', [id, 'Rua das Flores, 100 - Centro']));
  assert.equal((await viagemMotorista(loginM1, id)).endereco_entrega, 'Rua das Flores, 100 - Centro');
  await como(gestorA, () => q('delete from viagens where id = $1', [id]));
});

test('reenviar o mesmo lançamento (mesmo UUID) não duplica', async () => {
  const id = await uuid();
  const sql = `insert into paradas (id, viagem_id, tipo, local_nome, avaliacao_estrelas)
               values ($1, $2, 'almoco', 'Restaurante do Zé', 4) on conflict (id) do nothing`;
  await como(loginM1, async () => {
    await q(sql, [id, t1]);
    await q(sql, [id, t1]);
  });
  const r = await um('select count(*)::int as n, min(motorista_id::text) as m from paradas where id = $1', [id]);
  assert.equal(r.n, 1);
  assert.equal(r.m, m1);
});

test('finalizar exige canhoto e gera combustível estimado', async () => {
  await assert.rejects(como(loginM1, () => q('select finalizar_viagem($1, 1200)', [t1])), /canhoto/);
  await anexarCanhoto(loginM1, t1);
  await assert.rejects(como(loginM1, () => q('select finalizar_viagem($1, 900)', [t1])), /km final/);
  await como(loginM1, () => q('select finalizar_viagem($1, 1200)', [t1]));
  await como(loginM1, () => q('select finalizar_viagem($1, 5000)', [t1])); // reenvio: ignora

  const v = await viagemGestor(t1);
  assert.equal(v.status, 'finalizada');
  assert.equal(Number(v.km_final), 1200);
  assert.equal(v.combustivel_status, 'estimado');
  assert.equal(Number(v.combustivel_valor), 480); // 200 km ÷ 2,5 km/L × R$ 6,00
  assert.equal(Number(v.total_despesas), 150);
  assert.equal(Number(v.resultado_operacional), 1890); // 2800 − 480 − 150 − 280
  assert.equal(Number((await um('select km_atual from veiculos where id = $1', [v1])).km_atual), 1200);
});

test('tanque cheio no meio de viagem em andamento: rateio aguarda ela finalizar', async () => {
  t2 = await programar(m1, v1, 3000);
  await como(loginM1, async () => {
    await q('select iniciar_viagem($1, 1200)', [t2]);
    await q(`insert into abastecimentos (viagem_id, km, litros, preco_litro, tanque_cheio, forma_pagamento)
             values ($1, 1300, 50, 6.2, false, 'adiantamento')`, [t2]);
    await q(`insert into abastecimentos (viagem_id, km, litros, preco_litro, tanque_cheio, forma_pagamento)
             values ($1, 1500, 100, 6, true, 'cartao_empresa')`, [t2]);
  });

  const j = await um('select * from janelas_consumo where veiculo_id = $1', [v1]);
  assert.equal(Number(j.km_inicio), 1000);
  assert.equal(Number(j.km_fim), 1500);
  assert.equal(Number(j.litros), 150);
  assert.equal(Number(j.custo_total), 910); // 310 + 600
  assert.equal(j.rateada, false);

  assert.equal((await viagemGestor(t1)).combustivel_status, 'estimado');
  const m = await viagemMotorista(loginM1, t2);
  assert.equal(Number(m.adiantamento_gasto), 310);
  assert.equal(Number(m.adiantamento_saldo), -310); // a reembolsar ao motorista
});

test('ao finalizar, o custo real é rateado por km e as viagens viram "apurado"', async () => {
  await anexarCanhoto(loginM1, t2);
  await como(loginM1, () => q('select finalizar_viagem($1, 1500)', [t2]));

  const a = await viagemGestor(t1);
  const b = await viagemGestor(t2);
  assert.equal(a.combustivel_status, 'apurado');
  assert.equal(b.combustivel_status, 'apurado');
  assert.equal(Number(a.combustivel_valor), 364); // 910 × 200/500
  assert.equal(Number(b.combustivel_valor), 546); // 910 × 300/500

  const veic = await um('select * from veiculos where id = $1', [v1]);
  assert.equal(Number(veic.consumo_medio_km_por_litro), 3.33); // 500 km ÷ 150 L
  assert.equal(Number(veic.preco_medio_referencia_combustivel), 6);
  assert.equal(Number(veic.km_atual), 1500);
});

test('mesmos dados em ordem inversa dão o mesmo resultado (sincronização atrasada)', async () => {
  await abastecer(v2, 1500, 100, 6, true);
  const b = await viagemFinalizada(m2, v2, 1200, 1500);
  await abastecer(v2, 1300, 50, 6.2, false);
  const a = await viagemFinalizada(m2, v2, 1000, 1200);
  await abastecer(v2, 1000, 200, 6, true);

  assert.equal(Number((await viagemGestor(a)).combustivel_valor), 364);
  assert.equal(Number((await viagemGestor(b)).combustivel_valor), 546);
  assert.equal((await viagemGestor(a)).combustivel_status, 'apurado');

  // Recalcular de novo não muda nada
  await q('select app.recalcular_combustivel($1)', [v2]);
  assert.equal(Number((await viagemGestor(a)).combustivel_valor), 364);
  assert.equal(Number((await viagemGestor(b)).combustivel_valor), 546);
});

test('viagem que cruza duas janelas: parte apurada + parte estimada', async () => {
  const c = await viagemFinalizada(m2, v2, 1500, 1900);
  await abastecer(v2, 1700, 80, 6, true); // fecha a janela 1500–1700 (R$ 480)

  const v = await viagemGestor(c);
  assert.equal(v.combustivel_status, 'estimado');
  // 480 reais dos 200 km já apurados + 200 km estimados a 3,04 km/L (700 km ÷ 230 L) × R$ 6,00
  assert.equal(Number(v.combustivel_valor), 874.74);

  await abastecer(v2, 1900, 70, 6, true); // fecha a janela 1700–1900 (R$ 420)
  const depois = await viagemGestor(c);
  assert.equal(depois.combustivel_status, 'apurado');
  assert.equal(Number(depois.combustivel_valor), 900);
});

test('rateio fecha nos centavos e Arla entra no custo mas não nos litros', async () => {
  const ids = [
    await viagemFinalizada(m2, v3, 0, 100),
    await viagemFinalizada(m2, v3, 100, 200),
    await viagemFinalizada(m2, v3, 200, 300),
  ];
  await abastecer(v3, 0, 100, 5, true);
  await abastecer(v3, 150, 4, 5, false, 'arla32'); // R$ 20
  await abastecer(v3, 300, 16, 5, true); // R$ 80

  const j = await um('select * from janelas_consumo where veiculo_id = $1', [v3]);
  assert.equal(Number(j.custo_total), 100);
  assert.equal(Number(j.litros), 16);

  const valores = [];
  for (const id of ids) valores.push(Number((await viagemGestor(id)).combustivel_valor));
  assert.deepEqual([...valores].sort(), [33.33, 33.33, 33.34]);
  assert.equal(Math.round(valores.reduce((s, x) => s + x, 0) * 100), 10000);
});

test('consumo ajustado pelo gestor depois do último fechamento passa a valer', async () => {
  await como(gestorA, () => q('update veiculos set consumo_medio_informado = 2.8 where id = $1', [v3]));
  assert.equal(
    Number((await um('select consumo_medio_km_por_litro as c from veiculos where id = $1', [v3])).c),
    2.8,
  );
});

test('adiantamento sugerido pela média da rota', async () => {
  const s = await como(gestorA, () => um(`select * from sugerir_adiantamento(' curitiba ', 'PATO BRANCO')`));
  assert.equal(Number(s.valor), 500);
  assert.equal(s.quantidade, 1);
  const vazio = await como(gestorA, () => um(`select * from sugerir_adiantamento('X', 'Y')`));
  assert.equal(vazio.valor, null);
  assert.equal(vazio.quantidade, 0);
});

test('cliente não consegue forjar campos derivados', async () => {
  await como(gestorA, () =>
    q(`update viagens set comissao_valor = 1, valor_frete_total = 1, combustivel_valor = 1,
       combustivel_status = 'estimado', adiantamento_gasto = 1 where id = $1`, [t1]),
  );
  const v = await viagemGestor(t1);
  assert.equal(Number(v.valor_frete_total), 2800);
  assert.equal(Number(v.comissao_valor), 280);
  assert.equal(Number(v.combustivel_valor), 364);
  assert.equal(v.combustivel_status, 'apurado');
  assert.equal(Number(v.adiantamento_gasto), 100);
});

test('mudar a comissão no cadastro não altera viagem já iniciada', async () => {
  await como(gestorA, () => q('update motoristas set comissao_percentual = 20 where id = $1', [m1]));
  await como(gestorA, () => q(`update viagens set observacoes = 'x' where id = $1`, [t1]));
  assert.equal(Number((await viagemGestor(t1)).comissao_valor), 280);

  const nova = await programar(m1, v1, 1000);
  assert.equal(Number((await viagemGestor(nova)).comissao_valor), 200);
  await como(gestorA, () => q(`update motoristas set modelo_remuneracao = 'assalariado' where id = $1`, [m1]));
  await como(gestorA, () => q(`update viagens set observacoes = 'y' where id = $1`, [nova]));
  assert.equal(Number((await viagemGestor(nova)).comissao_valor), 0);
});

test('isolamento entre tenants', async () => {
  await como(gestorB, async () => {
    assert.equal((await q('select id from viagens')).length, 0);
    assert.equal((await q('select id from veiculos')).length, 0);
    assert.equal((await q('select id from motoristas')).length, 0);
    assert.equal((await q('select id from despesas')).length, 0);
    assert.equal((await q('select id from janelas_consumo')).length, 0);
    assert.equal((await q('select id from tenants')).length, 1);
    await assert.rejects(
      q(`insert into despesas (viagem_id, categoria, valor, forma_pagamento, comprovante_path) values ($1, 'X', 10, 'adiantamento', 'c.jpg')`, [t1]),
    );
    await assert.rejects(
      q(`insert into viagens (tenant_id, motorista_id, veiculo_id, origem, destino) values ($1, $2, $3, 'A', 'B')`, [tenantA, m1, v1]),
    );
    await assert.rejects(q('select iniciar_viagem($1, 10)', [t1]), /não encontrada/);
    const r = await db.query(`update viagens set valor_frete = 0 where id = $1`, [t1]);
    assert.equal(r.affectedRows, 0);
  });
  assert.equal(Number((await viagemGestor(t1)).valor_frete), 2000);
});

test('limites do motorista', async () => {
  const aberta = await programar(m2, v2, 500);
  await como(loginM2, () => q('select iniciar_viagem($1, 1900)', [aberta]));

  await como(loginM1, async () => {
    assert.equal((await q('select id from viagens')).length, 0, 'não lê a tabela viagens');
    assert.equal((await q('select id from janelas_consumo')).length, 0);
    assert.equal((await q('select id from motoristas')).length, 1, 'só o próprio cadastro');
    assert.equal((await q('select * from viagens_do_motorista() where id = $1', [aberta])).length, 0);
    // viagem de outro motorista
    await assert.rejects(
      q(`insert into despesas (viagem_id, categoria, valor, forma_pagamento, comprovante_path) values ($1, 'X', 10, 'adiantamento', 'c.jpg')`, [aberta]),
    );
    await assert.rejects(q('select finalizar_viagem($1, 2000)', [aberta]), /não encontrada/);
    // viagem própria já finalizada
    await assert.rejects(
      q(`insert into despesas (viagem_id, categoria, valor, forma_pagamento, comprovante_path) values ($1, 'X', 10, 'adiantamento', 'c.jpg')`, [t1]),
    );
    assert.ok((await q('select id from despesas where viagem_id = $1', [t1])).length > 0, 'mas ainda lê');
    await assert.rejects(q(`update veiculos set km_atual = 1 where id = $1 returning id`, [v1]).then((r) => {
      if (r.length === 0) throw new Error('sem permissão');
    }));
  });

  // motorista só lança carga complementar
  await como(loginM2, async () => {
    await assert.rejects(
      q(`insert into complementos (viagem_id, valor, tipo, origem_lancamento) values ($1, 10, 'diaria_espera', 'gestor')`, [aberta]),
    );
    await q(`insert into complementos (viagem_id, valor) values ($1, 10)`, [aberta]);
  });
  await como(gestorA, () =>
    q(`insert into complementos (viagem_id, valor, tipo) values ($1, 320, 'diaria_espera')`, [aberta]),
  );
  assert.equal(Number((await viagemGestor(aberta)).valor_frete_total), 830);
});

test('storage: motorista só envia para a própria viagem em andamento', async () => {
  const aberta = (await um(`select id from viagens where motorista_id = $1 and status = 'em_andamento'`, [m2])).id;
  const enviar = (caminho) =>
    q(`insert into storage.objects (bucket_id, name) values ('comprovantes', $1)`, [caminho]);

  await como(loginM2, async () => {
    await enviar(`${tenantA}/${aberta}/foto.jpg`);
    await assert.rejects(enviar(`${tenantB}/${aberta}/foto.jpg`));
    await assert.rejects(enviar(`${tenantA}/${t1}/foto.jpg`));
    await assert.rejects(enviar(`${tenantA}/qualquer/foto.jpg`));
  });
  await como(loginM1, async () => {
    assert.equal((await q('select id from storage.objects')).length, 0);
  });
  await como(gestorB, async () => {
    assert.equal((await q('select id from storage.objects')).length, 0);
  });
  await como(gestorA, async () => {
    assert.equal((await q('select id from storage.objects')).length, 1);
  });
});

test('motorista inativo ou aparelho revogado perde o acesso', async () => {
  await como(gestorA, () => q(`update motoristas set status = 'inativo' where id = $1`, [m1]));
  await como(loginM1, async () => {
    assert.equal((await q('select * from viagens_do_motorista()')).length, 0);
    assert.equal((await q('select id from veiculos')).length, 0);
    assert.equal((await q('select id from despesas')).length, 0);
  });

  await db.query('update usuarios set ativo = false where id = $1', [loginM2]);
  await como(loginM2, async () => {
    assert.equal((await q('select * from viagens_do_motorista()')).length, 0);
    assert.equal((await q('select id from veiculos')).length, 0);
  });
});

test('ativação do aparelho do motorista por CPF + código', async () => {
  const m3 = await novoMotorista('Carlos', '33333333333', v3);
  const aparelho1 = await uuid();
  const aparelho2 = await uuid();
  for (const id of [aparelho1, aparelho2]) await db.query('insert into auth.users (id) values ($1)', [id]);
  const gerar = () => como(gestorA, async () => (await um('select gerar_codigo_ativacao($1) as c', [m3])).c);
  const ativar = (aparelho, cpf, codigo) =>
    comoAparelho(aparelho, async () => (await um('select ativar_aparelho($1, $2) as ok', [cpf, codigo])).ok);
  const acesso = (aparelho) => comoAparelho(aparelho, () => q('select * from meu_acesso()'));

  // só o gestor do próprio tenant gera código
  await assert.rejects(como(gestorB, () => q('select gerar_codigo_ativacao($1)', [m3])), /não encontrado/);
  await assert.rejects(comoAparelho(aparelho1, () => q('select gerar_codigo_ativacao($1)', [m3])), /gestor/);
  // sessão anônima não cria transportadora nem enxerga nada antes de ativar
  await assert.rejects(comoAparelho(aparelho1, () => q(`select criar_tenant('Golpe')`)), /e-mail e senha/);
  assert.equal((await acesso(aparelho1)).length, 0);

  let codigo = await gerar();
  assert.match(codigo, /^[0-9]{6}$/);
  const errado = codigo === '000000' ? '111111' : '000000';

  // código errado ou CPF errado não ativa; 5 erros travam o código
  assert.equal(await ativar(aparelho1, '99999999999', codigo), false);
  for (let i = 0; i < 5; i++) assert.equal(await ativar(aparelho1, '333.333.333-33', errado), false);
  assert.equal(await ativar(aparelho1, '333.333.333-33', codigo), false, 'travado após 5 erros');

  // gestor gera outro: ativa (CPF com máscara, código de uso único)
  codigo = await gerar();
  assert.equal(await ativar(aparelho1, '333.333.333-33', codigo), true);
  assert.equal(await ativar(aparelho2, '33333333333', codigo), false, 'código não vale duas vezes');
  const a = (await acesso(aparelho1))[0];
  assert.equal(a.papel, 'motorista');
  assert.equal(a.tenant_id, tenantA);
  assert.equal(a.tenant_nome, 'Transportes A');
  assert.equal(a.nome, 'Carlos');
  assert.equal(a.motorista_id, m3);

  // ativar um segundo aparelho derruba o primeiro
  assert.equal(await ativar(aparelho2, '33333333333', await gerar()), true);
  assert.equal((await acesso(aparelho1)).length, 0);
  assert.equal((await acesso(aparelho2)).length, 1);

  // gestor revoga
  await como(gestorA, () => q('select revogar_aparelho($1)', [m3]));
  assert.equal((await acesso(aparelho2)).length, 0);
  await comoAparelho(aparelho2, async () => {
    assert.equal((await q('select id from veiculos')).length, 0);
  });

  // código expirado não vale
  codigo = await gerar();
  await db.query(`update ativacoes_motorista set expira_em = now() - interval '1 minute' where motorista_id = $1`, [m3]);
  assert.equal(await ativar(aparelho2, '33333333333', codigo), false);

  // a tabela de códigos não é legível por ninguém pela API
  await assert.rejects(como(gestorA, () => q('select * from ativacoes_motorista')), /permission denied/);

  const g = (await como(gestorA, () => q('select * from meu_acesso()')))[0];
  assert.equal(g.papel, 'admin');
  assert.equal(g.motorista_id, null);
});

test('relatórios do gestor: resumo, desempenho por placa e alertas', async () => {
  // Tenant novo, para os números não dependerem dos outros testes
  const gestorC = await uuid();
  await db.query('insert into auth.users (id) values ($1)', [gestorC]);
  await como(gestorC, () => q(`select criar_tenant('Transportes C')`));
  const c = (fn) => como(gestorC, fn);
  const hoje = (await um(`select (now() at time zone 'America/Sao_Paulo')::date::text as d`)).d;

  const vc = await c(async () => (await um(
    `insert into veiculos (placa, modelo, consumo_medio_informado, km_atual) values ('CCC0C00', 'Volvo FH', 2.5, 1000) returning id`)).id);
  const mc = await c(async () => (await um(
    `insert into motoristas (nome, cpf, comissao_percentual, cnh_validade) values ('Marcelo', '44444444444', 10, current_date + 12) returning id`)).id);
  await c(() => q(`insert into motoristas (nome, cpf, cnh_validade) values ('Vencido', '55555555555', current_date - 1)`));

  await c(() => q(
    `insert into abastecimentos (veiculo_id, km, litros, preco_litro, tanque_cheio, forma_pagamento) values ($1, 1000, 100, 6, true, 'cartao_empresa')`, [vc]));
  const viagem = await c(async () => (await um(
    `insert into viagens (motorista_id, veiculo_id, origem, destino, valor_frete, valor_adiantamento, status, km_inicial, km_final, data_hora_chegada)
     values ($1, $2, 'A', 'B', 5000, 300, 'finalizada', 1000, 1500, now()) returning id`, [mc, vc])).id);
  await c(() => q(`insert into despesas (viagem_id, categoria, valor, forma_pagamento, comprovante_path) values ($1, 'Pedágio', 120, 'adiantamento', 'c.jpg')`, [viagem]));
  await c(() => q(`insert into despesas (viagem_id, categoria, valor, forma_pagamento, comprovante_path) values ($1, 'Almoço', 40, 'proprio_bolso', 'c.jpg')`, [viagem]));
  await c(() => q(`insert into complementos (viagem_id, valor, tipo) values ($1, 500, 'diaria_espera')`, [viagem]));
  await c(() => q(
    `insert into manutencoes (veiculo_id, tipo, descricao, valor, km, proxima_em_km) values ($1, 'preventiva', 'troca de óleo', 480, 1000, 800)`, [vc]));
  await c(() => q(`insert into custos_fixos (descricao, valor_mensal) values ('Seguro', 1000), ('Rastreador', 150.50)`));
  await c(() => q(`insert into custos_fixos (descricao, valor_mensal, inicio, fim) values ('Encerrado', 999, '2020-01-01', '2020-12-31')`));
  await c(() => q(`insert into pneus (veiculo_id, eixo, lado, estado) values ($1, 2, 'direito', 'atencao'), ($1, 1, 'esquerdo', 'bom')`, [vc]));

  const v = await c(() => um('select * from viagens where id = $1', [viagem]));
  assert.equal(Number(v.valor_frete_total), 5500);
  assert.equal(Number(v.comissao_valor), 550);
  assert.equal(Number(v.combustivel_valor), 1200); // 500 km ÷ 2,5 × 6 (estimado)
  assert.equal(Number(v.gasto_proprio_bolso), 40);
  assert.equal(Number(v.adiantamento_saldo), 180);

  const r = await c(() => um('select * from resumo_financeiro($1, $1)', [hoje]));
  assert.equal(Number(r.faturamento), 5500);
  assert.equal(Number(r.combustivel), 1200);
  assert.equal(Number(r.despesas), 160);
  assert.equal(Number(r.comissoes), 550);
  assert.equal(Number(r.manutencoes), 480);
  assert.equal(Number(r.custos_operacionais), 2390);
  assert.equal(Number(r.custos_fixos), 1150.5);
  assert.equal(Number(r.resultado), 1959.5);
  assert.equal(Number(r.km_rodado), 500);
  assert.equal(r.viagens, 1);
  assert.equal(r.viagens_combustivel_estimado, 1);
  assert.equal(r.adiantamentos_abertos, 1);
  assert.equal(Number(r.adiantamento_a_devolver), 180);
  assert.equal(Number(r.adiantamento_a_reembolsar), 0);

  // período sem nada: tudo zero, mas o adiantamento em aberto continua aparecendo
  const vazio = await c(() => um(`select * from resumo_financeiro('2020-06-01', '2020-06-30')`));
  assert.equal(Number(vazio.faturamento), 0);
  assert.equal(Number(vazio.custos_fixos), 999);
  assert.equal(vazio.adiantamentos_abertos, 1);

  const d = await c(() => q('select * from desempenho_por_veiculo($1, $1)', [hoje]));
  assert.equal(d.length, 1);
  assert.equal(d[0].placa, 'CCC0C00');
  assert.equal(Number(d[0].resultado_operacional), 3110); // 5500 − 1200 − 550 − 160 − 480
  // único caminhão ativo: fica com todo o custo fixo geral
  assert.equal(Number(d[0].custos_fixos_proprios), 0);
  assert.equal(Number(d[0].custos_fixos_rateados), 1150.5);
  assert.equal(Number(d[0].resultado), 1959.5);
  assert.equal(Number(d[0].margem_percentual), 35.6);
  assert.equal(Number(d[0].custo_fixo_por_km), 2.3); // 1150,50 ÷ 500 km

  const alertas = await c(() => q('select * from alertas_gestor() order by mensagem'));
  const textos = alertas.map((a) => `${a.destino}/${a.gravidade}: ${a.mensagem}`);
  assert.deepEqual(textos, [
    'motoristas/aviso: Motorista Marcelo: CNH vence em 12 dia(s).',
    'motoristas/perigo: Motorista Vencido: CNH vencida.',
    'pneus/aviso: Pneu eixo 2 direito (CCC0C00): precisa de atenção.',
    'manutencoes/aviso: Veículo CCC0C00: troca de óleo a 300 km do limite.',
  ]);

  // outro tenant e motorista não enxergam nada disso
  const rb = await como(gestorB, () => um('select * from resumo_financeiro($1, $1)', [hoje]));
  assert.equal(Number(rb.faturamento), 0);
  assert.equal(Number(rb.custos_fixos), 0);
  assert.equal((await como(gestorB, () => q('select * from alertas_gestor()'))).length, 0);
  assert.equal((await como(gestorB, () => q('select id from manutencoes'))).length, 0);
  assert.equal((await como(gestorB, () => q('select id from custos_fixos'))).length, 0);
  assert.equal((await como(gestorB, () => q('select id from pneus'))).length, 0);
  await assert.rejects(como(gestorB, () => q(`insert into pneus (veiculo_id, eixo, lado) values ($1, 3, 'direito')`, [vc])));
  await assert.rejects(como(gestorB, () => q(`insert into custos_fixos (descricao, valor_mensal, veiculo_id) values ('X', 1, $1)`, [vc])));
});

test('custos fixos: por caminhão, anual e rateio do geral', async () => {
  const gestorE = await uuid();
  await db.query('insert into auth.users (id) values ($1)', [gestorE]);
  await como(gestorE, () => q(`select criar_tenant('Transportes E')`));
  const e = (fn) => como(gestorE, fn);
  const hoje = (await um(`select (now() at time zone 'America/Sao_Paulo')::date::text as d`)).d;

  const novoVeiculo = (placa, status = 'ativo') =>
    e(async () => (await um(`insert into veiculos (placa, modelo, status) values ($1, 'Scania', $2) returning id`, [placa, status])).id);
  const v1 = await novoVeiculo('EEE1E11');
  const v2 = await novoVeiculo('EEE2E22');
  const v3 = await novoVeiculo('EEE3E33', 'em_manutencao'); // conta como ativo (só está na oficina)
  const vInativo = await novoVeiculo('EEE4E44', 'inativo');

  // anual: o banco guarda o valor mensal (o que o cliente mandar é ignorado)
  const ipva = await e(async () => (await um(
    `insert into custos_fixos (descricao, categoria, periodicidade, valor_anual, valor_mensal, veiculo_id)
     values ('IPVA', 'ipva_licenciamento', 'anual', 6000, 1, $1) returning *`, [v1])));
  assert.equal(Number(ipva.valor_mensal), 500);
  await e(() => q(`update custos_fixos set valor_anual = 1000 where id = $1`, [ipva.id]));
  assert.equal(Number((await e(() => um('select valor_mensal from custos_fixos where id = $1', [ipva.id]))).valor_mensal), 83.33);
  // voltar para mensal apaga o valor anual
  await e(() => q(`update custos_fixos set periodicidade = 'mensal', valor_mensal = 500 where id = $1`, [ipva.id]));
  const mensal = await e(() => um('select valor_mensal, valor_anual from custos_fixos where id = $1', [ipva.id]));
  assert.equal(Number(mensal.valor_mensal), 500);
  assert.equal(mensal.valor_anual, null);

  await assert.rejects(e(() => q(`insert into custos_fixos (descricao, valor_mensal, categoria) values ('X', 10, 'inventada')`)));
  await assert.rejects(e(() => q(`insert into custos_fixos (descricao, valor_mensal, periodicidade) values ('X', 10, 'anual')`)));

  await e(() => q(`insert into custos_fixos (descricao, categoria, valor_mensal, veiculo_id) values ('Parcela', 'financiamento', 4000, $1)`, [v2]));
  await e(() => q(`insert into custos_fixos (descricao, categoria, valor_mensal, veiculo_id) values ('Seguro antigo', 'seguro', 700, $1)`, [vInativo]));
  await e(() => q(`insert into custos_fixos (descricao, categoria, valor_mensal) values ('Contador', 'administrativo', 900), ('Sistema', 'administrativo', 100)`));

  const me = await e(async () => (await um(
    `insert into motoristas (nome, cpf, cnh_validade) values ('Edu', '66666666666', current_date + 400) returning id`)).id);
  const vg = await e(async () => (await um(
    `insert into viagens (motorista_id, veiculo_id, origem, destino, valor_frete, status, km_inicial, km_final, data_hora_chegada)
     values ($2, $1, 'A', 'B', 3000, 'finalizada', 0, 1000, now()) returning id`, [v1, me])).id);
  assert.ok(vg);

  const d = await e(() => q('select * from desempenho_por_veiculo($1, $1)', [hoje]));
  const porPlaca = Object.fromEntries(d.map((x) => [x.placa, x]));
  // geral de 1.000 dividido entre os 3 ativos = 333,33 cada; inativo aparece só pelo custo próprio
  assert.deepEqual(Object.keys(porPlaca), ['EEE1E11', 'EEE2E22', 'EEE3E33', 'EEE4E44']);
  assert.equal(Number(porPlaca.EEE1E11.custos_fixos_proprios), 500);
  assert.equal(Number(porPlaca.EEE1E11.custos_fixos_rateados), 333.33);
  assert.equal(Number(porPlaca.EEE1E11.custos_fixos), 833.33);
  assert.equal(Number(porPlaca.EEE1E11.resultado), Number(porPlaca.EEE1E11.resultado_operacional) - 833.33);
  assert.equal(Number(porPlaca.EEE1E11.custo_fixo_por_km), 0.83);
  // caminhão parado: prejuízo do tamanho do custo fixo
  assert.equal(Number(porPlaca.EEE2E22.resultado), -4333.33);
  assert.equal(porPlaca.EEE2E22.margem_percentual, null);
  assert.equal(porPlaca.EEE2E22.custo_fixo_por_km, null);
  assert.equal(Number(porPlaca.EEE3E33.custos_fixos), 333.33);
  assert.equal(Number(porPlaca.EEE4E44.custos_fixos_rateados), 0);
  assert.equal(Number(porPlaca.EEE4E44.custos_fixos), 700);
  assert.ok(vInativo && v3);

  // resumo da transportadora soma tudo
  const r = await e(() => um('select custos_fixos from resumo_financeiro($1, $1)', [hoje]));
  assert.equal(Number(r.custos_fixos), 6200);
});

test('caminhão fora de um custo geral: vale a partir do mês atual e não mexe no passado', async () => {
  const gestorF = await uuid();
  await db.query('insert into auth.users (id) values ($1)', [gestorF]);
  await como(gestorF, () => q(`select criar_tenant('Transportes F')`));
  const f = (fn) => como(gestorF, fn);
  const mes = (await um(`select app.mes_atual()::text as m`)).m;
  const mesPassado = (await um(`select (app.mes_atual() - interval '1 month')::date::text as m`)).m;

  const novo = (placa) => f(async () => (await um(`insert into veiculos (placa, modelo) values ($1, 'Volvo') returning id`, [placa])).id);
  const [a, b, c] = [await novo('FFF1F11'), await novo('FFF2F22'), await novo('FFF3F33')];
  const custo = (descricao, valor) =>
    f(async () => (await um(
      `insert into custos_fixos (descricao, categoria, valor_mensal, inicio) values ($1, 'administrativo', $2, $3) returning id`,
      [descricao, valor, mesPassado])).id);
  const contador = await custo('Contador', 900);
  const sistema = await custo('Sistema', 300);
  const parcelaA = await f(async () => (await um(
    `insert into custos_fixos (descricao, categoria, valor_mensal, veiculo_id) values ('Parcela', 'financiamento', 1000, $1) returning id`, [a])).id);
  const rateado = async (inicio) => {
    const d = await f(() => q('select placa, custos_fixos_rateados from desempenho_por_veiculo($1, $1)', [inicio]));
    return Object.fromEntries(d.map((x) => [x.placa, Number(x.custos_fixos_rateados)]));
  };
  assert.deepEqual(await rateado(mes), { FFF1F11: 400, FFF2F22: 400, FFF3F33: 400 });

  // tira A só do contador: o contador fica entre B e C; o sistema continua com os três
  await f(() => q('select tirar_do_custo_geral($1, $2)', [a, contador]));
  await f(() => q('select tirar_do_custo_geral($1, $2)', [a, contador])); // não duplica
  assert.deepEqual(await rateado(mes), { FFF1F11: 100, FFF2F22: 550, FFF3F33: 550 });
  assert.deepEqual(await rateado(mesPassado), { FFF1F11: 400, FFF2F22: 400, FFF3F33: 400 }, 'mês anterior não muda');
  const total = (await f(() => um('select custos_fixos from resumo_financeiro($1, $1)', [mes]))).custos_fixos;
  assert.equal(Number(total), 2200, 'os custos da transportadora continuam inteiros');

  // só custo geral: o custo próprio de um caminhão não entra
  await assert.rejects(f(() => q('select tirar_do_custo_geral($1, $2)', [b, parcelaA])), /Custo geral não encontrado/);

  // voltar no mesmo mês desfaz
  await f(() => q('select voltar_ao_custo_geral($1, $2)', [a, contador]));
  assert.equal((await f(() => q('select * from custo_geral_fora'))).length, 0);

  // saiu no mês passado e volta agora: o mês passado continua sem ele
  await f(() => q('select tirar_do_custo_geral($1, $2)', [a, contador]));
  await db.query(`update custo_geral_fora set inicio = $1 where veiculo_id = $2`, [mesPassado, a]);
  await f(() => q('select voltar_ao_custo_geral($1, $2)', [a, contador]));
  assert.deepEqual(await rateado(mesPassado), { FFF1F11: 100, FFF2F22: 550, FFF3F33: 550 });
  assert.deepEqual(await rateado(mes), { FFF1F11: 400, FFF2F22: 400, FFF3F33: 400 });

  // pelo menos um caminhão fica em cada custo
  await f(() => q('select tirar_do_custo_geral($1, $2)', [a, sistema]));
  await f(() => q('select tirar_do_custo_geral($1, $2)', [b, sistema]));
  await assert.rejects(f(() => q('select tirar_do_custo_geral($1, $2)', [c, sistema])), /Pelo menos um caminhão/);
  await f(() => q('select tirar_do_custo_geral($1, $2)', [c, contador])); // outro custo: pode

  // excluir o custo apaga junto quem estava fora dele
  await f(() => q('delete from custos_fixos where id = $1', [sistema]));
  assert.equal((await f(() => q('select * from custo_geral_fora where custo_fixo_id = $1', [sistema]))).length, 0);

  // gravação só pelas funções; outra transportadora não vê nem mexe
  await assert.rejects(f(() => q(`insert into custo_geral_fora (veiculo_id, custo_fixo_id, inicio) values ($1, $2, $3)`, [b, contador, mes])));
  await como(gestorA, async () => {
    assert.equal((await q('select id from custo_geral_fora')).length, 0);
    await assert.rejects(q('select tirar_do_custo_geral($1, $2)', [b, contador]), /não encontrado/);
  });
});

test('motorista: resumo do mês, edição da própria viagem e parada sugerida', async () => {
  const gestorD = await uuid();
  const aparelho = await uuid();
  for (const id of [gestorD, aparelho]) await db.query('insert into auth.users (id) values ($1)', [id]);
  const tenantD = await como(gestorD, async () => (await um(`select criar_tenant('Transportes D') as id`)).id);
  const g = (fn) => como(gestorD, fn);
  const m = (fn) => comoAparelho(aparelho, fn);
  const hoje = (await um(`select (now() at time zone 'America/Sao_Paulo')::date::text as d`)).d;

  const vd = await g(async () => (await um(`insert into veiculos (placa, modelo) values ('DDD0D00', 'Iveco') returning id`)).id);
  const md = await g(async () => (await um(
    `insert into motoristas (nome, cpf, comissao_percentual) values ('Davi', '66666666666', 12) returning id`)).id);
  await db.query(`insert into usuarios (id, tenant_id, papel, motorista_id) values ($1, $2, 'motorista', $3)`, [aparelho, tenantD, md]);

  // viagem antiga na mesma rota, com parada avaliada
  const antiga = await g(async () => (await um(
    `insert into viagens (motorista_id, veiculo_id, origem, destino, valor_frete, status, km_inicial, km_final, data_hora_chegada)
     values ($1, $2, 'Curitiba', 'Pato Branco', 2000, 'finalizada', 0, 400, now()) returning id`, [md, vd])).id);
  await g(() => q(
    `insert into paradas (viagem_id, tipo, local_nome, avaliacao_estrelas) values
     ($1, 'almoco', 'Restaurante do Zé', 4), ($1, 'pernoite', 'Posto Ruim', 1)`, [antiga]));

  const resumo = await m(() => um('select * from resumo_motorista($1, $1)', [hoje]));
  assert.equal(resumo.viagens, 1);
  assert.equal(Number(resumo.km_rodado), 400);
  assert.equal(Number(resumo.comissao), 240);

  // o motorista cadastra, edita e só então inicia
  const nova = await uuid();
  await m(() => q(`select criar_viagem_motorista($1, $2, ' curitiba', 'PATO BRANCO ', 1000)`, [nova, vd]));
  let v = await m(() => um('select * from viagens_do_motorista() where id = $1', [nova]));
  assert.equal(v.editavel, true);
  assert.equal(Number(v.valor_adiantamento), 0);
  await m(() => q(`select editar_viagem_motorista($1, $2, 'Curitiba', 'Pato Branco', 1500, current_date, 'Cliente Y')`, [nova, vd]));
  v = await m(() => um('select * from viagens_do_motorista() where id = $1', [nova]));
  assert.equal(Number(v.valor_frete), 1500);
  assert.equal(Number(v.comissao_valor), 180);
  assert.equal(v.cliente, 'Cliente Y');

  const sugestao = await m(() => q('select * from parada_sugerida($1)', [nova]));
  assert.equal(sugestao.length, 1);
  assert.equal(sugestao[0].local_nome, 'Restaurante do Zé');
  assert.equal(Number(sugestao[0].media_estrelas), 4);

  // viagem criada pelo gestor não é editável pelo motorista
  const doGestor = await g(async () => (await um(
    `insert into viagens (motorista_id, veiculo_id, origem, destino, valor_frete) values ($1, $2, 'X', 'Y', 900) returning id`, [md, vd])).id);
  assert.equal((await m(() => um('select editavel from viagens_do_motorista() where id = $1', [doGestor]))).editavel, false);
  await assert.rejects(m(() => q(`select editar_viagem_motorista($1, $2, 'X', 'Y', 1)`, [doGestor, vd])), /Só é possível editar/);

  // depois de iniciar, não edita mais
  await m(() => q('select iniciar_viagem($1, 400)', [nova]));
  await assert.rejects(m(() => q(`select editar_viagem_motorista($1, $2, 'X', 'Y', 1)`, [nova, vd])), /Só é possível editar/);

  // outro tenant não recebe sugestão desta viagem
  assert.equal((await como(gestorA, () => q('select * from parada_sugerida($1)', [nova]))).length, 0);
});

test('visitante sem login não acessa nada', async () => {
  await como(null, async () => {
    await assert.rejects(q('select id from viagens'), /permission denied/);
    await assert.rejects(q(`select criar_tenant('X')`), /permission denied/);
  }, 'anon');
});

test('contas: admin único por empresa, gestor, primeiro acesso e usuários da empresa', async () => {
  const admin = await uuid();
  const gestor = await uuid();
  const mot = await uuid();
  const estranho = await uuid();
  for (const [id, email] of [[admin, 'admin@e.com'], [gestor, 'gestor@e.com'], [mot, '44444444444@motorista'], [estranho, 'x@x.com']]) {
    await db.query('insert into auth.users (id, email) values ($1, $2)', [id, email]);
  }
  const tenantE = await como(admin, async () => (await um(`select criar_tenant('Transportes E', 'Ana') as id`)).id);

  // quem cria a transportadora é o admin, com avaliação de 30 dias
  const a = (await como(admin, () => q('select * from meu_acesso()')))[0];
  assert.equal(a.papel, 'admin');
  assert.equal(a.assinatura_status, 'trial');
  assert.equal(a.assinatura_liberada, true);
  assert.equal(a.assinatura_dias_restantes, 30);
  assert.equal(a.primeiro_acesso, false);

  // um admin só por empresa (a Edge Function grava com service_role; aqui, direto)
  await assert.rejects(
    db.query(`insert into usuarios (id, tenant_id, papel) values ($1, $2, 'admin')`, [gestor, tenantE]),
    /usuarios_um_admin_por_tenant/,
  );
  await db.query(
    `insert into usuarios (id, tenant_id, papel, nome, primeiro_acesso) values ($1, $2, 'gestor', 'Beto', true)`,
    [gestor, tenantE],
  );
  const mE = await como(admin, async () =>
    (await um(`insert into motoristas (nome, cpf) values ('Davi', '44444444444') returning id`)).id);
  await db.query(
    `insert into usuarios (id, tenant_id, papel, motorista_id, primeiro_acesso) values ($1, $2, 'motorista', $3, true)`,
    [mot, tenantE, mE],
  );

  // gestor usa o painel, mas não gerencia usuários
  await como(gestor, async () => {
    assert.equal((await q('select id from motoristas')).length, 1);
    await assert.rejects(q('select * from usuarios_da_empresa()'), /admin/);
    await assert.rejects(q('select definir_acesso_usuario($1, false)', [mot]), /admin/);
  });
  // ninguém altera a própria assinatura pela API
  await assert.rejects(
    como(admin, () => q(`update tenants set assinatura_status = 'vitalicio' where id = $1`, [tenantE])),
    /permission denied/,
  );
  await como(admin, () => q(`update tenants set nome = 'Transportes E Ltda' where id = $1`, [tenantE]));

  // senha temporária: primeiro_acesso até trocar
  assert.equal((await como(gestor, () => q('select * from meu_acesso()')))[0].primeiro_acesso, true);
  await como(gestor, () => q('select concluir_primeiro_acesso()'));
  assert.equal((await como(gestor, () => q('select * from meu_acesso()')))[0].primeiro_acesso, false);

  // admin lista os usuários: e-mail para gestor, CPF para motorista
  const lista = await como(admin, () => q('select * from usuarios_da_empresa()'));
  assert.deepEqual(lista.map((u) => [u.papel, u.login]), [
    ['admin', 'admin@e.com'],
    ['gestor', 'gestor@e.com'],
    ['motorista', '44444444444'],
  ]);

  // admin desliga e religa o motorista; não desliga a si mesmo; não mexe em outra empresa
  await como(admin, () => q('select definir_acesso_usuario($1, false)', [mot]));
  assert.equal((await como(mot, () => q('select * from meu_acesso()'))).length, 0);
  await como(admin, () => q('select definir_acesso_usuario($1, true)', [mot]));
  assert.equal((await como(mot, () => q('select * from meu_acesso()'))).length, 1);
  await assert.rejects(como(admin, () => q('select definir_acesso_usuario($1, false)', [admin])), /admin/);
  await assert.rejects(como(admin, () => q('select definir_acesso_usuario($1, false)', [loginM2])), /não encontrado/);

  // usuário sem empresa não vê nada
  assert.equal((await como(estranho, () => q('select * from meu_acesso()'))).length, 0);
});

test('assinatura: vencida fecha o acesso no servidor, com carência', async () => {
  const admin = await uuid();
  await db.query('insert into auth.users (id, email) values ($1, $2)', [admin, 'f@f.com']);
  const tenantF = await como(admin, async () => (await um(`select criar_tenant('Transportes F') as id`)).id);
  await como(admin, () => q(`insert into veiculos (placa, modelo) values ('FFF1F11', 'Volvo')`));
  const veiculos = () => como(admin, () => q('select id from veiculos'));
  const acesso = async () => (await como(admin, () => q('select * from meu_acesso()')))[0];

  // avaliação vencida há 3 dias: ainda na carência (10 dias)
  await db.query(`update tenants set trial_expira_em = now() - interval '3 days' where id = $1`, [tenantF]);
  let a = await acesso();
  assert.equal(a.assinatura_liberada, true);
  assert.equal(a.assinatura_em_carencia, true);
  assert.equal(a.assinatura_dias_restantes, 0);
  assert.equal(a.assinatura_dias_carencia, 7);
  assert.equal((await veiculos()).length, 1);

  // passou da carência: meu_acesso ainda responde (para o aviso), o resto fecha
  await db.query(`update tenants set trial_expira_em = now() - interval '11 days' where id = $1`, [tenantF]);
  a = await acesso();
  assert.equal(a.assinatura_liberada, false);
  assert.equal((await veiculos()).length, 0);

  // bloqueada também fecha; vitalícia libera
  await db.query(`update tenants set assinatura_status = 'bloqueado' where id = $1`, [tenantF]);
  assert.equal((await acesso()).assinatura_liberada, false);
  await db.query(`update tenants set assinatura_status = 'vitalicio' where id = $1`, [tenantF]);
  a = await acesso();
  assert.equal(a.assinatura_liberada, true);
  assert.equal(a.assinatura_dias_restantes, -1);
  assert.equal((await veiculos()).length, 1);
});

test('super admin: vê as empresas, os usuários e controla a assinatura', async () => {
  const dono = await uuid();
  const admin = await uuid();
  await db.query('insert into auth.users (id, email) values ($1, $2), ($3, $4)', [dono, 'dono@frota.com', admin, 'g@g.com']);
  await db.query('insert into plataforma_admins (usuario_id, primeiro_acesso) values ($1, true)', [dono]);
  const tenantG = await como(admin, async () => (await um(`select criar_tenant('Transportes G', 'Gil') as id`)).id);

  // ninguém além do super admin chama as funções da plataforma nem lê a tabela
  for (const sql of [
    'select * from plataforma_empresas()',
    `select * from plataforma_usuarios('${tenantG}')`,
    `select plataforma_assinatura('${tenantG}', 'vitalicio')`,
  ]) {
    await assert.rejects(como(admin, () => q(sql)), /plataforma/);
  }
  await assert.rejects(como(admin, () => q('select * from plataforma_admins')), /permission denied/);
  assert.equal((await como(admin, () => um('select sou_superadmin() as s'))).s, false);
  assert.equal((await como(admin, () => q('select * from minha_plataforma()'))).length, 0);

  await como(dono, async () => {
    assert.equal((await um('select sou_superadmin() as s')).s, true);
    // senha temporária: obrigado a trocar no primeiro login
    assert.equal((await um('select * from minha_plataforma()')).primeiro_acesso, true);
    await q('select concluir_primeiro_acesso()');
    assert.equal((await um('select * from minha_plataforma()')).primeiro_acesso, false);
    // super admin não pertence a nenhuma transportadora nem cria uma
    assert.equal((await q('select * from meu_acesso()')).length, 0);
    assert.equal((await q('select id from viagens')).length, 0);
    await assert.rejects(q(`select criar_tenant('Minha')`), /plataforma/);

    const empresas = await q('select * from plataforma_empresas()');
    const g = empresas.find((e) => e.tenant_id === tenantG);
    assert.equal(g.nome, 'Transportes G');
    assert.equal(g.assinatura_status, 'trial');
    assert.equal(g.admin_nome, 'Gil');
    assert.equal(g.admin_email, 'g@g.com');
    assert.equal(g.qtd_usuarios, 1);
    assert.ok(empresas.length >= 5);

    const usuarios = await q('select * from plataforma_usuarios($1)', [tenantG]);
    assert.deepEqual(usuarios.map((u) => [u.papel, u.login]), [['admin', 'g@g.com']]);

    await q(`select plataforma_assinatura($1, 'ativar', 30)`, [tenantG]);
    let t = await um('select * from plataforma_empresas() where tenant_id = $1', [tenantG]);
    assert.equal(t.assinatura_status, 'ativo');
    assert.equal(t.assinatura_dias_restantes, 30);
    // renovar antes de vencer soma ao período pago
    await q(`select plataforma_assinatura($1, 'ativar', 365)`, [tenantG]);
    t = await um('select * from plataforma_empresas() where tenant_id = $1', [tenantG]);
    assert.equal(t.assinatura_dias_restantes, 395);

    await q(`select plataforma_assinatura($1, 'bloquear')`, [tenantG]);
    t = await um('select * from plataforma_empresas() where tenant_id = $1', [tenantG]);
    assert.equal(t.assinatura_liberada, false);
    await q(`select plataforma_assinatura($1, 'vitalicio')`, [tenantG]);
    t = await um('select * from plataforma_empresas() where tenant_id = $1', [tenantG]);
    assert.equal(t.assinatura_status, 'vitalicio');
    await assert.rejects(q(`select plataforma_assinatura($1, 'apagar')`, [tenantG]), /inválida/);
  });
});

test('caminhão vinculado a um motorista ativo não vai para outro', async () => {
  const vx = await novoVeiculo('XYZ9Z99');
  const m1 = await novoMotorista('Primeiro', '70000000001', vx);
  await assert.rejects(novoMotorista('Segundo', '70000000002', vx), /motoristas_um_ativo_por_veiculo/);
  // inativo libera o caminhão
  await como(gestorA, () => q(`update motoristas set status = 'inativo' where id = $1`, [m1]));
  const m2 = await novoMotorista('Segundo', '70000000002', vx);
  // e não volta a ativo enquanto o caminhão estiver com outro
  await assert.rejects(
    como(gestorA, () => q(`update motoristas set status = 'ativo' where id = $1`, [m1])),
    /motoristas_um_ativo_por_veiculo/,
  );
  assert.ok(m2);
});

test('pagamento direto ao posto: não mexe no adiantamento e só o gestor marca como pago', async () => {
  const vp = await novoVeiculo('PIX1A11');
  const mp = await novoMotorista('Paulo', '80000000001', vp);
  const login = await uuid();
  await db.query('insert into auth.users (id) values ($1)', [login]);
  await db.query(`insert into usuarios (id, tenant_id, papel, motorista_id) values ($1, $2, 'motorista', $3)`, [login, tenantA, mp]);
  const vg = await programar(mp, vp, 3000, 1000);

  const ids = await como(login, async () => {
    await q('select iniciar_viagem($1, 5000)', [vg]);
    const pix = (await um(
      `insert into abastecimentos (viagem_id, veiculo_id, km, litros, preco_litro, forma_pagamento, chave_pix)
       values ($1, $2, 5300, 200, 6, 'pix_empresa', 'posto@pix.com') returning id`,
      [vg, vp],
    ));
    const prazo = (await um(
      `insert into despesas (viagem_id, categoria, valor, forma_pagamento, vencimento, comprovante_path)
       values ($1, 'Borracharia', 150, 'a_prazo', current_date + 5, 'c.jpg') returning id`,
      [vg],
    ));
    // motorista não enxerga nem mexe nos pagamentos
    assert.equal((await q('select id from pagamentos')).length, 0);
    return { pix: pix.id, prazo: prazo.id };
  });

  const v = await viagemGestor(vg);
  assert.equal(Number(v.adiantamento_gasto), 0);
  assert.equal(Number(v.gasto_proprio_bolso), 0);
  assert.equal(Number(v.total_despesas), 150);
  const pg = await um('select * from pagamentos where abastecimento_id = $1', [ids.pix]);
  assert.equal(pg.pago_em, null);
  assert.equal(pg.chave_pix, 'posto@pix.com');
  assert.equal(Number(pg.valor), 1200);
  const pd = await um('select * from pagamentos where despesa_id = $1', [ids.prazo]);
  assert.equal(pd.forma, 'a_prazo');

  await como(gestorA, () => q(`update pagamentos set pago_em = current_date where abastecimento_id = $1`, [ids.pix]));
  assert.notEqual((await um('select pago_em from pagamentos where abastecimento_id = $1', [ids.pix])).pago_em, null);
  await assert.rejects(
    como(gestorA, () => q(`insert into despesas (viagem_id, categoria, valor, forma_pagamento) values ($1, 'X', 1, 'boleto')`, [vg])),
    /despesas_forma_pagamento_check/,
  );
});

test('preço por litro com 4 casas: total bate com a nota com desconto', async () => {
  const vn = await novoVeiculo('NOT4A44');
  await abastecer(vn, 1000, 420, 6.7402, true);
  const a = await um(`select preco_litro, total from abastecimentos where veiculo_id = $1`, [vn]);
  assert.equal(Number(a.preco_litro), 6.7402);
  assert.equal(Number(a.total), 2830.88);
});

test('gestor lança complemento de frete e ele soma ao frete total', async () => {
  const vc = await novoVeiculo('CMP1A11');
  const mc = await novoMotorista('Carlos', '90000000001', vc);
  const vg = await programar(mc, vc, 1000);
  await como(gestorA, () =>
    q(
      `insert into complementos (viagem_id, origem_lancamento, tipo, valor, descricao)
       values ($1, 'gestor', 'complemento', 250, 'Chapecó → Xanxerê, 2 paletes')`,
      [vg],
    ),
  );
  assert.equal(Number((await viagemGestor(vg)).valor_frete_total), 1250);
  // sem descrição não entra
  await assert.rejects(
    como(gestorA, () =>
      q(`insert into complementos (viagem_id, origem_lancamento, tipo, valor) values ($1, 'gestor', 'complemento', 10)`, [vg]),
    ),
    /complementos_complemento_descrito/,
  );
});

test('gestor inicia e finaliza a viagem pelo painel, com as mesmas regras do app', async () => {
  const vo = await novoVeiculo('OPR1A11');
  const mo = await novoMotorista('Otávio', '91000000001', vo);
  const vg = await programar(mo, vo, 2000);
  await como(gestorA, () => q(`select iniciar_viagem($1, 50000, '2026-10-01T12:00:00Z')`, [vg]));
  let v = await viagemGestor(vg);
  assert.equal(v.status, 'em_andamento');
  assert.equal(Number(v.km_inicial), 50000);
  // sem canhoto não finaliza
  await assert.rejects(como(gestorA, () => q('select finalizar_viagem($1, 50800)', [vg])), /canhoto/);
  await como(gestorA, () =>
    q(`insert into documentos (viagem_id, tipo, arquivo_path) values ($1, 'canhoto', 'c.jpg')`, [vg]),
  );
  await assert.rejects(como(gestorA, () => q('select finalizar_viagem($1, 49000)', [vg])), /km final/);
  await como(gestorA, () => q('select finalizar_viagem($1, 50800)', [vg]));
  v = await viagemGestor(vg);
  assert.equal(v.status, 'finalizada');
  assert.equal(Number(v.km_final), 50800);
});

test('despesa com adiantamento, próprio bolso ou a prazo exige comprovante', async () => {
  const vd = await novoVeiculo('CPV1A11');
  const md = await novoMotorista('Diego', '92000000001', vd);
  const vg = await programar(md, vd, 1000);
  for (const forma of ['adiantamento', 'proprio_bolso', 'a_prazo']) {
    await assert.rejects(
      como(gestorA, () =>
        q(`insert into despesas (viagem_id, categoria, valor, forma_pagamento) values ($1, 'X', 10, $2)`, [vg, forma]),
      ),
      /despesas_comprovante_obrigatorio/,
    );
  }
  // cartão da empresa e PIX da empresa não exigem
  await como(gestorA, () =>
    q(`insert into despesas (viagem_id, categoria, valor, forma_pagamento) values ($1, 'X', 10, 'cartao_empresa')`, [vg]),
  );
});

test('clientes: cadastro por transportadora e viagem com ou sem cliente cadastrado', async () => {
  const cli = await como(gestorA, async () =>
    (await um(`insert into clientes (nome, documento, cidade) values ('Cooperativa X', '12345678000199', 'Pato Branco') returning id`)).id,
  );
  // outra transportadora não vê
  await como(gestorB, async () => assert.equal((await q('select id from clientes')).length, 0));
  // motorista não lê clientes
  await como(loginM1, async () => assert.equal((await q('select id from clientes')).length, 0));
  // documento repetido na mesma transportadora não entra
  await assert.rejects(
    como(gestorA, () => q(`insert into clientes (nome, documento) values ('Outra', '12345678000199')`)),
    /clientes_documento_unico/,
  );

  const vc = await novoVeiculo('CLI1A11');
  const mc = await novoMotorista('Cláudio', '93000000001', vc);
  // com cliente cadastrado: o nome vem do cadastro
  const v1c = await como(gestorA, async () =>
    (await um(
      `insert into viagens (motorista_id, veiculo_id, origem, destino, valor_frete, cliente_id, cliente)
       values ($1, $2, 'A', 'B', 1000, $3, 'qualquer coisa') returning id, cliente`,
      [mc, vc, cli],
    )),
  );
  assert.equal(v1c.cliente, 'Cooperativa X');
  // avulso: só o nome digitado
  const avulsa = await como(gestorA, async () =>
    (await um(
      `insert into viagens (motorista_id, veiculo_id, origem, destino, valor_frete, cliente)
       values ($1, $2, 'A', 'B', 800, 'Mudança do Gilberto') returning cliente, cliente_id`,
      [mc, vc],
    )),
  );
  assert.equal(avulsa.cliente, 'Mudança do Gilberto');
  assert.equal(avulsa.cliente_id, null);
  // cliente de outra transportadora não pode ser usado
  const cliB = await como(gestorB, async () => (await um(`insert into clientes (nome) values ('Do B') returning id`)).id);
  await assert.rejects(
    como(gestorA, () =>
      q(`insert into viagens (motorista_id, veiculo_id, origem, destino, valor_frete, cliente_id) values ($1, $2, 'A', 'B', 1, $3)`, [mc, vc, cliB]),
    ),
  );
});

test('formas de recebimento: parcelas somam 100% e a viagem herda a forma do cliente', async () => {
  const p7030 = JSON.stringify([
    { percentual: 70, base: 'saida', dias: 0, tipo_dias: 'corridos', dia_semana: null },
    { percentual: 30, base: 'entrega', dias: 10, tipo_dias: 'corridos', dia_semana: null },
  ]);
  const forma = await como(gestorA, async () =>
    (await um(`insert into formas_recebimento (nome, parcelas) values ('70/30 — 10 dias', $1) returning id`, [p7030])).id,
  );
  // não soma 100
  await assert.rejects(
    como(gestorA, () =>
      q(`insert into formas_recebimento (nome, parcelas) values ('Errada', $1)`, [
        JSON.stringify([{ percentual: 60, base: 'saida', dias: 0, tipo_dias: 'corridos' }]),
      ]),
    ),
    /somar 100/,
  );
  // dia da semana fora de 0..6
  await assert.rejects(
    como(gestorA, () =>
      q(`insert into formas_recebimento (nome, parcelas) values ('Quarta', $1)`, [
        JSON.stringify([{ percentual: 100, base: 'entrega', dias: 21, tipo_dias: 'corridos', dia_semana: 9 }]),
      ]),
    ),
    /Dia da semana/,
  );
  await como(gestorB, async () => assert.equal((await q('select id from formas_recebimento')).length, 0));

  const cli = await como(gestorA, async () =>
    (await um(`insert into clientes (nome, forma_recebimento_id) values ('Cliente 70/30', $1) returning id`, [forma])).id,
  );
  const vr = await novoVeiculo('REC1A11');
  const mr = await novoMotorista('Renato', '94000000001', vr);
  const v = await como(gestorA, async () =>
    (await um(
      `insert into viagens (motorista_id, veiculo_id, origem, destino, valor_frete, cliente_id)
       values ($1, $2, 'A', 'B', 1000, $3) returning forma_recebimento_id, forma_pagamento_frete`,
      [mr, vr, cli],
    )),
  );
  assert.equal(v.forma_recebimento_id, forma);
  assert.equal(v.forma_pagamento_frete, '70/30 — 10 dias');
});

test('financeiro: recebimentos pela forma, complemento, adiantamento e pagamentos automáticos', async () => {
  const dia = (d) => d.toISOString().slice(0, 10);
  const vf = await novoVeiculo('FIN1A11');
  const mf = await novoMotorista('Fábio', '95000000001', vf);
  // 70% na saída + 30% em 10 dias corridos após a entrega, pago só na quarta (3)
  const forma = await como(gestorA, async () =>
    (await um(`insert into formas_recebimento (nome, parcelas) values ('70/30 quarta', $1) returning id`, [
      JSON.stringify([
        { percentual: 70, base: 'saida', dias: 0, tipo_dias: 'corridos', dia_semana: null },
        { percentual: 30, base: 'entrega', dias: 10, tipo_dias: 'corridos', dia_semana: 3 },
      ]),
    ])).id,
  );
  // data prevista: sexta 02/10/2026
  const vg = await como(gestorA, async () =>
    (await um(
      `insert into viagens (motorista_id, veiculo_id, origem, destino, valor_frete, valor_adiantamento, data_prevista, forma_recebimento_id)
       values ($1, $2, 'A', 'B', 1000.01, 300, '2026-10-02', $3) returning id`,
      [mf, vf, forma],
    )).id,
  );
  // adiantamento vira pagamento ao motorista, ainda não pago (viagem não saiu)
  let ad = await um(`select * from pagamentos where viagem_id = $1 and origem = 'adiantamento'`, [vg]);
  assert.equal(Number(ad.valor), 300);
  assert.equal(ad.favorecido, 'Fábio');
  assert.equal(ad.pago_em, null);

  // parcelas nascem sozinhas ao cadastrar a viagem com a forma
  let rs = await q(`select * from recebimentos where viagem_id = $1 order by ordem`, [vg]);
  assert.equal(rs.length, 2);
  assert.equal(Number(rs[0].valor), 700.01);
  assert.equal(Number(rs[1].valor), 300); // 1000,01 - 700,01
  // antes de sair: a da saída vence na data prevista (sexta 02/10); a da entrega, sem previsão de
  // chegada, fica sem data ("vence na entrega")
  assert.equal(dia(rs[0].vencimento), '2026-10-02');
  assert.equal(rs[1].vencimento, null);

  // saída real em 05/10 e entrega em 08/10 (quinta) → +10 = 18/10 (domingo) → quarta 21/10
  await como(gestorA, () => q(`select iniciar_viagem($1, 1000, '2026-10-05T12:00:00-03')`, [vg]));
  await como(gestorA, () => q(`insert into documentos (viagem_id, tipo, arquivo_path) values ($1, 'canhoto', 'c.jpg')`, [vg]));
  await como(gestorA, () => q(`select finalizar_viagem($1, 1500, '2026-10-08T15:00:00-03')`, [vg]));
  rs = await q(`select * from recebimentos where viagem_id = $1 order by ordem`, [vg]);
  assert.equal(dia(rs[0].vencimento), '2026-10-05');
  assert.equal(dia(rs[1].vencimento), '2026-10-21');
  ad = await um(`select * from pagamentos where viagem_id = $1 and origem = 'adiantamento'`, [vg]);
  assert.equal(dia(ad.pago_em), '2026-10-05', 'adiantamento pago na saída');

  // recebe a 1ª parcela; um pedágio adicional de 100 muda o frete → só a parcela em aberto muda
  await como(gestorA, () => q(`update recebimentos set recebido_em = '2026-10-05' where viagem_id = $1 and ordem = 1`, [vg]));
  await como(gestorA, () =>
    q(`insert into complementos (viagem_id, origem_lancamento, tipo, valor) values ($1, 'gestor', 'pedagio_adicional', 100)`, [vg]),
  );
  rs = await q(`select * from recebimentos where viagem_id = $1 and origem = 'frete' order by ordem`, [vg]);
  assert.equal(Number(rs[0].valor), 700.01, 'recebida fica como está');
  assert.equal(Number(rs[1].valor), 400, 'em aberto absorve o pedágio');

  // complemento gera recebimento próprio (prazo da última parcela) e não entra nas parcelas
  await como(gestorA, () =>
    q(
      `insert into complementos (viagem_id, origem_lancamento, tipo, valor, descricao) values ($1, 'gestor', 'complemento', 250, 'Retorno com paletes')`,
      [vg],
    ),
  );
  const rc = await um(`select * from recebimentos where viagem_id = $1 and origem = 'complemento'`, [vg]);
  assert.equal(Number(rc.valor), 250);
  assert.equal(dia(rc.vencimento), '2026-10-21');
  rs = await q(`select * from recebimentos where viagem_id = $1 and origem = 'frete' order by ordem`, [vg]);
  assert.equal(Number(rs[1].valor), 400, 'o complemento não soma às parcelas');

  // cartão da empresa: já pago; próprio bolso: reembolso ao motorista; adiantamento: não gera
  const vg2 = await programar(mf, vf, 500);
  await como(gestorA, () => q(`select iniciar_viagem($1, 2000)`, [vg2]));
  await como(gestorA, () =>
    q(`insert into despesas (viagem_id, categoria, valor, forma_pagamento) values ($1, 'Pedágio', 40, 'cartao_empresa')`, [vg2]),
  );
  await como(gestorA, () =>
    q(`insert into despesas (viagem_id, categoria, valor, forma_pagamento, comprovante_path) values ($1, 'Almoço', 35, 'proprio_bolso', 'c.jpg')`, [vg2]),
  );
  await como(gestorA, () =>
    q(`insert into despesas (viagem_id, categoria, valor, forma_pagamento, comprovante_path) values ($1, 'Café', 10, 'adiantamento', 'c.jpg')`, [vg2]),
  );
  const pgs = await q(`select * from pagamentos where viagem_id = $1 and origem = 'despesa' order by valor`, [vg2]);
  assert.equal(pgs.length, 2, 'adiantamento não gera pagamento');
  assert.equal(pgs[0].forma, 'proprio_bolso');
  assert.equal(pgs[0].favorecido, 'Fábio');
  assert.equal(pgs[0].pago_em, null);
  assert.equal(pgs[1].forma, 'cartao_empresa');
  assert.notEqual(pgs[1].pago_em, null);

  // outra transportadora não vê
  await como(gestorB, async () => {
    assert.equal((await q('select id from recebimentos')).length, 0);
    assert.equal((await q('select id from pagamentos')).length, 0);
    await assert.rejects(q('select gerar_recebimentos($1)', [vg]), /não encontrada/);
  });
});

test('recebimentos acompanham a forma de recebimento da viagem', async () => {
  const va = await novoVeiculo('AUT1A11');
  const ma = await novoMotorista('Aldo', '96500000001', va);
  const [f1, f2] = await como(gestorA, async () => [
    (await um(`insert into formas_recebimento (nome, parcelas) values ('à vista auto', $1) returning id`, [
      JSON.stringify([{ percentual: 100, base: 'entrega', dias: 0, tipo_dias: 'corridos', dia_semana: null }]),
    ])).id,
    (await um(`insert into formas_recebimento (nome, parcelas) values ('50/50 auto', $1) returning id`, [
      JSON.stringify([
        { percentual: 50, base: 'saida', dias: 0, tipo_dias: 'corridos', dia_semana: null },
        { percentual: 50, base: 'entrega', dias: 0, tipo_dias: 'corridos', dia_semana: null },
      ]),
    ])).id,
  ]);
  const parcelas = (vg) => q(`select * from recebimentos where viagem_id = $1 and origem = 'frete' order by ordem`, [vg]);

  // sem forma: nada; herdada do cliente: cria
  const vSem = await programar(ma, va, 800);
  assert.equal((await parcelas(vSem)).length, 0);
  const cli = await como(gestorA, async () =>
    (await um(`insert into clientes (nome, forma_recebimento_id) values ('Cliente Auto', $1) returning id`, [f1])).id,
  );
  await como(gestorA, () => q(`update viagens set cliente_id = $2 where id = $1`, [vSem, cli]));
  let rs = await parcelas(vSem);
  assert.equal(rs.length, 1);
  assert.equal(Number(rs[0].valor), 800);

  // trocar a forma refaz as parcelas
  await como(gestorA, () => q(`update viagens set forma_recebimento_id = $2 where id = $1`, [vSem, f2]));
  rs = await parcelas(vSem);
  assert.equal(rs.length, 2);
  assert.deepEqual(rs.map((r) => Number(r.valor)), [400, 400]);

  // recebida fica; voltar para à vista não mexe nela
  await como(gestorA, () => q(`update recebimentos set recebido_em = '2026-11-01' where viagem_id = $1 and ordem = 1`, [vSem]));
  await como(gestorA, () => q(`update viagens set forma_recebimento_id = $2 where id = $1`, [vSem, f1]));
  rs = await parcelas(vSem);
  assert.equal(rs.length, 1);
  assert.notEqual(rs[0].recebido_em, null);

  // tirar a forma apaga só o que não foi recebido
  await como(gestorA, () => q(`update viagens set forma_recebimento_id = $2 where id = $1`, [vSem, f2]));
  assert.equal((await parcelas(vSem)).length, 2);
  await como(gestorA, () => q(`update viagens set cliente_id = null, forma_recebimento_id = null where id = $1`, [vSem]));
  rs = await parcelas(vSem);
  assert.equal(rs.length, 1);
  assert.notEqual(rs[0].recebido_em, null);
});

test('parcela da entrega: vence pela previsão de chegada; sem previsão fica sem data; chegada real manda', async () => {
  const vp = await novoVeiculo('PRV1A11');
  const mp = await novoMotorista('Paulo', '96600000001', vp);
  const forma = await como(gestorA, async () =>
    (await um(`insert into formas_recebimento (nome, parcelas) values ('70/30 previsão', $1) returning id`, [
      JSON.stringify([
        { percentual: 70, base: 'saida', dias: 0, tipo_dias: 'corridos', dia_semana: null },
        { percentual: 30, base: 'entrega', dias: 5, tipo_dias: 'corridos', dia_semana: null },
      ]),
    ])).id,
  );
  const vg = await programar(mp, vp, 1000);
  const venc = async () =>
    (await q(`select vencimento::text as v from recebimentos where viagem_id = $1 and origem = 'frete' order by ordem`, [vg])).map((r) => r.v);
  await como(gestorA, () =>
    q(`update viagens set data_prevista = '2026-12-10', forma_recebimento_id = $2 where id = $1`, [vg, forma]),
  );
  // sem previsão de chegada: a da entrega fica sem data
  assert.deepEqual(await venc(), ['2026-12-10', null]);
  // com previsão: previsão + 5 dias
  await como(gestorA, () => q(`update viagens set data_prevista_chegada = '2026-12-14' where id = $1`, [vg]));
  assert.deepEqual(await venc(), ['2026-12-10', '2026-12-19']);
  // previsão antes da saída é recusada
  await assert.rejects(
    como(gestorA, () => q(`update viagens set data_prevista_chegada = '2026-12-01' where id = $1`, [vg])),
    /viagens_chegada_depois_da_saida/,
  );
  // chegou (finalizada): vale a chegada real
  await como(gestorA, () => q(`update viagens set data_hora_chegada = '2026-12-16 15:00-03' where id = $1`, [vg]));
  assert.deepEqual(await venc(), ['2026-12-10', '2026-12-21']);
  // o motorista vê a previsão
  await como(gestorA, () => q(`update viagens set data_hora_chegada = null where id = $1`, [vg]));
});

test('conta corrigida à mão não é sobrescrita pelo recálculo', async () => {
  const ve = await novoVeiculo('EDT1A11');
  const me = await novoMotorista('Edu', '96000000001', ve);
  const forma = await como(gestorA, async () =>
    (await um(`insert into formas_recebimento (nome, parcelas) values ('50/50 edit', $1) returning id`, [
      JSON.stringify([
        { percentual: 50, base: 'saida', dias: 0, tipo_dias: 'corridos', dia_semana: null },
        { percentual: 50, base: 'entrega', dias: 5, tipo_dias: 'corridos', dia_semana: null },
      ]),
    ])).id,
  );
  const vg = await como(gestorA, async () =>
    (await um(
      `insert into viagens (motorista_id, veiculo_id, origem, destino, valor_frete, data_prevista, forma_recebimento_id)
       values ($1, $2, 'A', 'B', 1000, '2026-11-02', $3) returning id`,
      [me, ve, forma],
    )).id,
  );
  await como(gestorA, () => q('select gerar_recebimentos($1)', [vg]));
  // gestor corrige a 2ª parcela: R$ 450 vencendo em 30/11
  await como(gestorA, () =>
    q(`update recebimentos set valor = 450, valor_manual = true, vencimento = '2026-11-30', vencimento_manual = true where viagem_id = $1 and ordem = 2`, [vg]),
  );
  // frete muda: a 1ª acompanha, a 2ª (corrigida) fica
  await como(gestorA, () => q(`update viagens set valor_frete = 1200 where id = $1`, [vg]));
  let rs = await q(`select * from recebimentos where viagem_id = $1 order by ordem`, [vg]);
  assert.equal(Number(rs[0].valor), 600);
  assert.equal(Number(rs[1].valor), 450);
  assert.equal(rs[1].vencimento.toISOString().slice(0, 10), '2026-11-30');
  // gerar de novo refaz do zero
  await como(gestorA, () => q('select gerar_recebimentos($1)', [vg]));
  rs = await q(`select * from recebimentos where viagem_id = $1 order by ordem`, [vg]);
  assert.equal(Number(rs[1].valor), 600);
  assert.equal(rs[1].valor_manual, false);
});

test('conta com juros e desconto: valor final', async () => {
  const vj = await novoVeiculo('JUR1A11');
  const mj = await novoMotorista('Júlio', '97000000001', vj);
  const vg = await programar(mj, vj, 500, 100);
  await como(gestorA, () => q(`update pagamentos set juros = 12.5, desconto = 2.5 where viagem_id = $1 and origem = 'adiantamento'`, [vg]));
  const p = await um(`select valor_final from pagamentos where viagem_id = $1 and origem = 'adiantamento'`, [vg]);
  assert.equal(Number(p.valor_final), 110);
});

test('canhoto obrigatório é configurável pela transportadora e por viagem', async () => {
  const vc = await novoVeiculo('CAN1A11');
  const mc = await novoMotorista('Caio', '98000000001', vc);
  // padrão de quem já existe: exige
  const v1 = await programar(mc, vc, 500);
  assert.equal((await viagemGestor(v1)).exige_canhoto, true);

  // só o admin muda o padrão (gestorA é o admin do tenant A)
  await como(gestorA, () => q('select salvar_configuracoes(false)'));
  assert.equal((await como(gestorA, () => um('select * from minhas_configuracoes()'))).exige_canhoto, false);

  // viagem nova herda o padrão e finaliza sem canhoto
  const v2 = await programar(mc, vc, 500);
  assert.equal((await viagemGestor(v2)).exige_canhoto, false);
  await como(gestorA, () => q(`select iniciar_viagem($1, 70000)`, [v2]));
  await como(gestorA, () => q('select finalizar_viagem($1, 70500)', [v2]));
  assert.equal((await viagemGestor(v2)).status, 'finalizada');

  // o gestor pode exigir numa viagem específica; o motorista vê a marcação
  const v3 = await programar(mc, vc, 500);
  await como(gestorA, () => q('update viagens set exige_canhoto = true where id = $1', [v3]));
  await como(gestorA, () => q(`select iniciar_viagem($1, 70500)`, [v3]));
  await assert.rejects(como(gestorA, () => q('select finalizar_viagem($1, 71000)', [v3])), /canhoto/);

  await como(gestorA, () => q('select salvar_configuracoes(true)'));
});

test('gestor corrige e remove abastecimento e despesa de viagem finalizada', async () => {
  const gestorF = await uuid();
  await db.query('insert into auth.users (id) values ($1)', [gestorF]);
  await como(gestorF, () => q(`select criar_tenant('Transportes F')`));
  const f = (fn) => como(gestorF, fn);

  const vf = await f(async () => (await um(
    `insert into veiculos (placa, modelo, consumo_medio_informado, km_atual) values ('FFF1F11', 'Volvo', 2.5, 1000) returning id`)).id);
  const mf = await f(async () => (await um(
    `insert into motoristas (nome, cpf, cnh_validade) values ('Fabio', '77777777777', current_date + 400) returning id`)).id);
  const viagem = await f(async () => (await um(
    `insert into viagens (motorista_id, veiculo_id, origem, destino, valor_frete, status, km_inicial, km_final, data_hora_chegada)
     values ($1, $2, 'A', 'B', 5000, 'finalizada', 1000, 1500, now()) returning id`, [mf, vf])).id);

  const ab = await f(async () => (await um(
    `insert into abastecimentos (viagem_id, veiculo_id, km, litros, preco_litro, tanque_cheio, forma_pagamento, chave_pix)
     values ($1, $2, 1200, 100, 6, true, 'pix_empresa', 'posto@pix') returning id`, [viagem, vf])).id);
  const de = await f(async () => (await um(
    `insert into despesas (viagem_id, categoria, valor, forma_pagamento) values ($1, 'Pedágio', 80, 'pix_empresa') returning id`, [viagem])).id);
  assert.equal(Number((await um('select valor from pagamentos where abastecimento_id = $1', [ab])).valor), 600);

  // correção: a conta a pagar acompanha
  await f(() => q(`update abastecimentos set litros = 50 where id = $1`, [ab]));
  assert.equal(Number((await um('select valor from pagamentos where abastecimento_id = $1', [ab])).valor), 300);
  await f(() => q(`update despesas set valor = 95 where id = $1`, [de]));
  assert.equal(Number((await um('select valor from pagamentos where despesa_id = $1', [de])).valor), 95);
  assert.equal(Number((await um('select total_despesas from viagens where id = $1', [viagem])).total_despesas), 95);

  // remoção: a conta a pagar sai junto e os totais da viagem se refazem
  await f(() => q('delete from abastecimentos where id = $1', [ab]));
  await f(() => q('delete from despesas where id = $1', [de]));
  assert.equal((await um('select count(*)::int as n from pagamentos where viagem_id = $1 and origem in ($2, $3)', [viagem, 'abastecimento', 'despesa'])).n, 0);
  assert.equal(Number((await um('select total_despesas from viagens where id = $1', [viagem])).total_despesas), 0);
});

test('excluir viagem: apaga tudo dela; iniciada só o admin', async () => {
  const adminH = await uuid();
  const gestorH = await uuid();
  for (const id of [adminH, gestorH]) await db.query('insert into auth.users (id) values ($1)', [id]);
  const tenantH = await como(adminH, async () => (await um(`select criar_tenant('Transportes H') as id`)).id);
  await db.query(`insert into usuarios (id, tenant_id, papel) values ($1, $2, 'gestor')`, [gestorH, tenantH]);
  const adm = (fn) => como(adminH, fn);
  const ges = (fn) => como(gestorH, fn);

  const vh = await adm(async () => (await um(
    `insert into veiculos (placa, modelo, consumo_medio_informado, km_atual) values ('HHH1H11', 'Volvo', 2.5, 1000) returning id`)).id);
  const mh = await adm(async () => (await um(
    `insert into motoristas (nome, cpf, cnh_validade) values ('Hugo', '99999999991', current_date + 400) returning id`)).id);
  const forma = await adm(async () => (await um(`insert into formas_recebimento (nome, parcelas) values ('à vista H', $1) returning id`, [
    JSON.stringify([{ percentual: 100, base: 'entrega', dias: 0, tipo_dias: 'corridos', dia_semana: null }]),
  ])).id);
  const nova = (status) => adm(async () => (await um(
    `insert into viagens (motorista_id, veiculo_id, origem, destino, valor_frete, valor_adiantamento, forma_recebimento_id, status, km_inicial, km_final, data_hora_chegada)
     values ($1, $2, 'A', 'B', 5000, 300, $3, $4, case when $4 = 'programada' then null else 1000 end,
             case when $4 = 'finalizada' then 1500 end, case when $4 = 'finalizada' then now() end) returning id`,
    [mh, vh, forma, status])).id);

  const vf = await nova('finalizada');
  await adm(() => q(`insert into abastecimentos (viagem_id, veiculo_id, km, litros, preco_litro, tanque_cheio, forma_pagamento, comprovante_path)
     values ($1, $2, 1200, 100, 6, true, 'pix_empresa', 'h/v/abast.jpg')`, [vf, vh]));
  await adm(() => q(`insert into despesas (viagem_id, categoria, valor, forma_pagamento) values ($1, 'Pedágio', 80, 'pix_empresa')`, [vf]));
  await adm(() => q(`insert into complementos (viagem_id, origem_lancamento, tipo, valor, descricao) values ($1, 'gestor', 'complemento', 200, 'Paletes')`, [vf]));
  await adm(() => q(`insert into documentos (viagem_id, tipo, arquivo_path) values ($1, 'canhoto', 'h/v/canhoto.jpg')`, [vf]));
  const man = await adm(async () => (await um(
    `insert into manutencoes (veiculo_id, viagem_id, tipo, descricao, valor, km) values ($1, $2, 'corretiva', 'Freio', 500, 1100) returning id`,
    [vh, vf])).id);
  assert.equal(Number((await adm(() => um('select km_atual from veiculos where id = $1', [vh]))).km_atual), 1500);

  // gestor não exclui viagem iniciada (nem pela função, nem direto na tabela)
  await assert.rejects(ges(() => q('select excluir_viagem($1)', [vf])), /Só o administrador/);
  await assert.rejects(ges(() => q('delete from viagens where id = $1', [vf])), /Só o administrador/);
  // outra transportadora não acha
  await assert.rejects(como(gestorA, () => q('select excluir_viagem($1)', [vf])), /não encontrada/);

  const { arquivos } = await adm(() => um('select excluir_viagem($1) as arquivos', [vf]));
  assert.deepEqual([...arquivos].sort(), ['h/v/abast.jpg', 'h/v/canhoto.jpg']);
  for (const t of ['abastecimentos', 'despesas', 'complementos', 'documentos', 'paradas', 'recebimentos', 'pagamentos']) {
    assert.equal((await um(`select count(*)::int as n from ${t} where viagem_id = $1`, [vf])).n, 0, t);
  }
  assert.equal((await um('select count(*)::int as n from viagens where id = $1', [vf])).n, 0);
  const manut = await adm(() => um('select viagem_id from manutencoes where id = $1', [man]));
  assert.equal(manut.viagem_id, null, 'manutenção fica, sem a viagem');
  // km do caminhão volta (o maior que sobrou: km inicial da viagem / manutenção)
  assert.equal(Number((await adm(() => um('select km_atual from veiculos where id = $1', [vh]))).km_atual), 1100);

  // programada: o gestor também pode
  const vp = await nova('programada');
  await ges(() => q('select excluir_viagem($1)', [vp]));
  assert.equal((await um('select count(*)::int as n from viagens where id = $1', [vp])).n, 0);
});

test('corrigir km da viagem: refaz combustível e volta o km atual do caminhão', async () => {
  const gestorG = await uuid();
  await db.query('insert into auth.users (id) values ($1)', [gestorG]);
  await como(gestorG, () => q(`select criar_tenant('Transportes G')`));
  const g = (fn) => como(gestorG, fn);

  const vg = await g(async () => (await um(
    `insert into veiculos (placa, modelo, consumo_medio_informado, km_atual) values ('GGG1G11', 'Volvo', 2.5, 1000) returning id`)).id);
  const mg = await g(async () => (await um(
    `insert into motoristas (nome, cpf, cnh_validade) values ('Gil', '88888888888', current_date + 400) returning id`)).id);
  await g(() => q(
    `insert into abastecimentos (veiculo_id, km, litros, preco_litro, tanque_cheio, forma_pagamento) values ($1, 1000, 100, 6, true, 'cartao_empresa')`, [vg]));
  // viagem anterior já finalizada em 1.200
  await g(() => q(
    `insert into viagens (motorista_id, veiculo_id, origem, destino, valor_frete, status, km_inicial, km_final, data_hora_chegada)
     values ($1, $2, 'X', 'Y', 1000, 'finalizada', 1000, 1200, now() - interval '2 days')`, [mg, vg]));
  // odômetro digitado com dígitos a mais
  const viagem = await g(async () => (await um(
    `insert into viagens (motorista_id, veiculo_id, origem, destino, valor_frete, status, km_inicial, km_final, data_hora_chegada)
     values ($1, $2, 'A', 'B', 5000, 'finalizada', 1200, 1200779, now()) returning id`, [mg, vg])).id);
  assert.equal(Number((await um('select km_atual from veiculos where id = $1', [vg])).km_atual), 1200779);

  await g(() => q('update viagens set km_final = 1700 where id = $1', [viagem]));
  const v = await um('select km_final, combustivel_valor from viagens where id = $1', [viagem]);
  assert.equal(Number(v.combustivel_valor), 1200); // 500 km ÷ 2,5 × 6
  assert.equal(Number((await um('select km_atual from veiculos where id = $1', [vg])).km_atual), 1700);

  // km atual digitado pelo gestor (não veio desta viagem) não é mexido
  await g(() => q('update veiculos set km_atual = 5000 where id = $1', [vg]));
  await g(() => q('update viagens set km_final = 1650 where id = $1', [viagem]));
  assert.equal(Number((await um('select km_atual from veiculos where id = $1', [vg])).km_atual), 5000);
});

test('permissões do motorista: cadastrar viagem e carga extra, só o admin muda', async () => {
  const vp = await novoVeiculo('PER1A11');
  const mp = await novoMotorista('Paulo', '93100000001', vp);
  const loginP = await uuid();
  const gestorComum = await uuid();
  await db.query('insert into auth.users (id) values ($1), ($2)', [loginP, gestorComum]);
  await db.query(
    `insert into usuarios (id, tenant_id, papel, motorista_id) values ($1, $3, 'motorista', $4), ($2, $3, 'gestor', null)`,
    [loginP, gestorComum, tenantA, mp],
  );
  const perms = () => um('select pode_cadastrar_viagem, pode_carga_extra from motoristas where id = $1', [mp]);

  // padrão: pode tudo
  assert.deepEqual(await perms(), { pode_cadastrar_viagem: true, pode_carga_extra: true });

  // gestor que não é admin não muda as permissões (o resto do cadastro muda)
  await como(gestorComum, () => q(`update motoristas set pode_cadastrar_viagem = false, telefone = '41999999999' where id = $1`, [mp]));
  assert.equal((await perms()).pode_cadastrar_viagem, true);
  assert.equal((await um('select telefone from motoristas where id = $1', [mp])).telefone, '41999999999');

  // o admin tira as duas
  await como(gestorA, () => q(`update motoristas set pode_cadastrar_viagem = false, pode_carga_extra = false where id = $1`, [mp]));
  assert.deepEqual(await perms(), { pode_cadastrar_viagem: false, pode_carga_extra: false });

  const nova = await uuid();
  await assert.rejects(
    como(loginP, () => q(`select criar_viagem_motorista($1, $2, 'A', 'B', 1000)`, [nova, vp])),
    /não liberou/,
  );

  const aberta = await programar(mp, vp, 500);
  await como(loginP, () => q('select iniciar_viagem($1, 100)', [aberta]));
  await assert.rejects(como(loginP, () => q(`insert into complementos (viagem_id, valor) values ($1, 10)`, [aberta])));
  // o gestor continua lançando
  await como(gestorA, () => q(`insert into complementos (viagem_id, valor, tipo) values ($1, 50, 'diaria_espera')`, [aberta]));

  // liberado de novo: volta a funcionar, e reenviar a mesma viagem não falha
  await como(gestorA, () => q(`update motoristas set pode_cadastrar_viagem = true, pode_carga_extra = true where id = $1`, [mp]));
  await como(loginP, () => q(`insert into complementos (viagem_id, valor) values ($1, 10)`, [aberta]));
  await como(loginP, () => q(`select criar_viagem_motorista($1, $2, 'A', 'B', 1000)`, [nova, vp]));
  await como(gestorA, () => q(`update motoristas set pode_cadastrar_viagem = false where id = $1`, [mp]));
  await como(loginP, () => q(`select criar_viagem_motorista($1, $2, 'A', 'B', 1000)`, [nova, vp]));
  assert.equal((await como(loginP, () => q('select * from viagens_do_motorista() where id = $1', [nova]))).length, 1);
});
