import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { FormAbastecimentoGestor, FormDespesaGestor, FormDocumentoGestor } from '@/components/gestor/lancamentos-viagem';
import { Pagina } from '@/components/gestor/pagina';
import { CampoAnexo } from '@/components/motorista/base';
import { Aviso } from '@/components/ui/aviso';
import { Botao } from '@/components/ui/botao';
import { BotaoIcone } from '@/components/ui/botao-icone';
import { Campo } from '@/components/ui/campo';
import { CampoData } from '@/components/ui/campo-data';
import { CartaoResumo, Grade, SecaoRecolhivel } from '@/components/ui/cartao';
import { Janela } from '@/components/ui/janela';
import { Seletor } from '@/components/ui/seletor';
import { Selo } from '@/components/ui/selo';
import { Cores, Espaco, Raio } from '@/constants/tema';
import { avisoKmRodado } from '@/constants/viagem';
import { useSessao } from '@/context/SessaoContext';
import { useCarregar } from '@/hooks/use-carregar';
import type { Anexo } from '@/services/anexo.service';
import {
  gerarRecebimentos,
  situacaoDaConta,
  type Pagamento,
  type Recebimento,
} from '@/services/financeiro.service';
import { enviarDocumentoGestor, excluirAbastecimentoGestor, excluirDespesaGestor } from '@/services/lancamentos-gestor.service';
import { kmAtualDoVeiculo } from '@/services/veiculos.service';
import {
  atualizarComplementoGestor,
  atualizarViagem,
  carregarDetalheViagem,
  excluirComplemento,
  excluirViagem,
  finalizarViagemGestor,
  iniciarViagemGestor,
  lancarComplementoGestor,
  ROTULO_COMPLEMENTO,
  ROTULO_PAGAMENTO,
  ROTULO_STATUS,
  sugerirAdiantamento,
  TIPOS_DO_GESTOR,
  urlDoArquivo,
  type Abastecimento,
  type Complemento,
  type Despesa,
  type DetalheViagem as Detalhe,
  type FormaPagamento,
  type StatusViagem,
  type TipoComplemento,
  type Viagem,
} from '@/services/viagens.service';
import { somar } from '@/utils/dinheiro';
import { mensagemDeErro } from '@/utils/erros';
import {
  formatarData,
  formatarDataHora,
  formatarDecimal,
  formatarKm,
  formatarMoeda,
  formatarPercentual,
  hojeIso,
  lerData,
  lerDecimal,
  mascararDecimal,
  mascararInteiro,
} from '@/utils/formato';

type Props = {
  viagemId: string;
  nomeMotorista: string;
  placa: string;
  aoVoltar: () => void;
  aoEditar: (viagem: Viagem) => void;
};

/** Farol da margem (spec do gestor 6.3/6.5): ≥ 30% saudável, < 10% baixa. */
export function tomDaMargem(percentual: number | null): 'sucesso' | 'perigo' | 'neutro' {
  if (percentual === null) return 'neutro';
  if (percentual >= 30) return 'sucesso';
  if (percentual < 10) return 'perigo';
  return 'neutro';
}

// cor só do cartão de total (texto grande e em negrito, contraste suficiente)
const LARANJA = '#D97706';
// Cor por significado: azul entra, laranja sai, cinza sem dinheiro ou zerado; verde/vermelho só na margem.
const corDeSaida = (valor: number | null) => ((valor ?? 0) > 0 ? LARANJA : Cores.textoSuave);

const COR_DA_MARGEM = {
  sucesso: { cor: Cores.sucessoTexto, fundo: Cores.sucessoFundo },
  perigo: { cor: Cores.perigo, fundo: Cores.perigoFundo },
  neutro: { cor: Cores.texto },
} as const;

export function margemPercentual(v: Viagem): number | null {
  if (v.status !== 'finalizada' || !v.valor_frete_total || v.resultado_operacional === null) return null;
  return Math.round((v.resultado_operacional * 1000) / v.valor_frete_total) / 10;
}

export function SeloCombustivel({ status }: { status: string | null }) {
  if (status === 'apurado') return <Selo tipo="sucesso">Apurado</Selo>;
  if (status === 'estimado') return <Selo tipo="neutro">Estimado</Selo>;
  return null;
}

export function DetalheViagem({ viagemId, nomeMotorista, placa, aoVoltar, aoEditar }: Props) {
  const buscar = useCallback(() => carregarDetalheViagem(viagemId), [viagemId]);
  const { dados, erro, recarregar } = useCarregar(buscar);
  const [erroAcao, setErroAcao] = useState<string | null>(null);
  const [confirmandoExcluir, setConfirmandoExcluir] = useState(false);
  const { acesso } = useSessao();
  // iniciar/finalizar pelo painel (motorista sem app, esquecimento, viagem antiga)
  const [operacao, setOperacao] = useState<'iniciar' | 'finalizar' | null>(null);
  const [corrigindoKm, setCorrigindoKm] = useState(false);

  async function executar(acao: () => Promise<void>) {
    setErroAcao(null);
    try {
      await acao();
      recarregar();
    } catch (e) {
      setErroAcao(mensagemDeErro(e));
    }
  }

  if (!dados) {
    return (
      <Pagina titulo="Detalhe da viagem" acao={<Botao titulo="Voltar" variante="contorno" compacto onPress={aoVoltar} />}>
        {erro ? <Aviso tipo="erro">{erro}</Aviso> : <ActivityIndicator color={Cores.primaria} />}
      </Pagina>
    );
  }

  const { viagem: v } = dados;
  const status = v.status as StatusViagem;
  const margem = margemPercentual(v);
  const podeExcluir = status === 'programada' || acesso?.papel === 'admin';

  return (
    <Pagina
      titulo={`${v.origem} → ${v.destino}`}
      subtitulo={`${nomeMotorista} · ${placa} · ${formatarData(v.data_prevista)}`}
      subtituloAoLado
      larga
      acao={
        <View style={styles.acoesTopo}>
          <Botao titulo="Editar viagem" variante="azul" compacto onPress={() => aoEditar(v)} />
          {/* programada: gestor ou admin; iniciada/finalizada: só o admin (o banco confere) */}
          {podeExcluir ? (
            <Botao titulo="Excluir viagem" variante="vermelho" compacto onPress={() => setConfirmandoExcluir(true)} />
          ) : null}
          <Botao titulo="Voltar" variante="contorno" compacto onPress={aoVoltar} />
        </View>
      }>
      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
      {erroAcao ? <Aviso tipo="erro">{erroAcao}</Aviso> : null}

      {confirmandoExcluir ? (
        <View style={styles.confirmarExclusao}>
          <Text style={styles.confirmarTitulo}>Excluir esta viagem?</Text>
          <Text style={styles.confirmarTexto}>
            {status === 'programada'
              ? 'A viagem e as contas dela (a receber e o adiantamento) são apagadas.'
              : 'Apaga a viagem e tudo ligado a ela: abastecimentos, despesas, cargas extras, paradas, documentos e fotos, contas a receber e a pagar (mesmo as já recebidas ou pagas). Manutenções ligadas a ela continuam, sem a ligação.'}{' '}
            Não dá para desfazer.
          </Text>
          <View style={styles.linha}>
            <Botao
              titulo="Confirmar exclusão"
              variante="perigo"
              compacto
              onPress={() =>
                executar(async () => {
                  await excluirViagem(v.id);
                  aoVoltar();
                })
              }
            />
            <Botao titulo="Cancelar" variante="link" compacto onPress={() => setConfirmandoExcluir(false)} />
          </View>
        </View>
      ) : null}

      {/* dados da viagem: cada informação com o título em cima */}
      <View style={styles.quadro}>
        <View style={styles.quadroTopo}>
          <Text style={styles.percursoRotulo}>Dados da viagem</Text>
          <Selo tipo={status === 'finalizada' ? 'sucesso' : status === 'em_andamento' ? 'aviso' : 'info'}>
            {ROTULO_STATUS[status]}
          </Selo>
        </View>
        <View style={styles.dados}>
          <Dado rotulo="Cliente" valor={v.cliente || '—'} largo />
          <Dado rotulo="Carga" valor={v.carga || '—'} />
          <Dado rotulo="Previsão de saída" valor={formatarData(v.data_prevista) || '—'} />
          <Dado rotulo="Previsão de chegada" valor={formatarData(v.data_prevista_chegada) || '—'} />
          <Dado rotulo="Endereço de entrega" valor={v.endereco_entrega || '—'} largo />
          <Dado rotulo="Pagamento do frete" valor={v.forma_pagamento_frete || '—'} largo />
          <Dado rotulo="Canhoto" valor={v.exige_canhoto ? 'Exige' : 'Não exige'} />
        </View>
        {v.observacoes ? <Text style={styles.suave}>Observações: {v.observacoes}</Text> : null}
      </View>

      <Grade>
        <CartaoResumo
          estreito
          rotulo="Frete bruto"
          cor={Cores.primaria}
          valor={formatarMoeda(v.valor_frete_total)}
          detalhe={notaDoFrete(dados)}
        />
        <CartaoResumo
          estreito
          rotulo="Combustível"
          cor={corDeSaida(v.combustivel_valor)}
          valor={formatarMoeda(v.combustivel_valor)}
          extra={<SeloCombustivel status={v.combustivel_status} />}
          dica={
            v.combustivel_status === 'estimado'
              ? 'Km rodado × consumo médio; corrige no próximo tanque cheio.'
              : v.combustivel_status === 'apurado'
                ? 'Rateado dos abastecimentos com tanque cheio.'
                : 'Calculado ao finalizar.'
          }
        />
        <CartaoResumo
          estreito
          rotulo="Comissão"
          cor={corDeSaida(v.comissao_valor)}
          valor={formatarMoeda(v.comissao_valor)}
          detalhe={v.comissao_percentual > 0 ? `${formatarDecimal(v.comissao_percentual)}% do frete` : 'Motorista assalariado'}
        />
        <CartaoResumo estreito rotulo="Outras despesas" cor={corDeSaida(v.total_despesas)} valor={formatarMoeda(v.total_despesas)} />
        <CartaoResumo
          estreito
          rotulo="Margem"
          {...COR_DA_MARGEM[status === 'finalizada' ? tomDaMargem(margem) : 'neutro']}
          valor={status === 'finalizada' ? formatarMoeda(v.resultado_operacional) : '—'}
          detalhe={status === 'finalizada' ? formatarPercentual(margem) : 'Disponível ao finalizar'}
        />
      </Grade>

      <View style={styles.percurso}>
        <View style={styles.percursoLinha}>
          <Text style={styles.percursoRotulo}>Percurso</Text>
          <Dado rotulo="Km inicial" valor={formatarKm(v.km_inicial)} />
          <Dado rotulo="Km final" valor={formatarKm(v.km_final)} />
          {v.km_inicial !== null && v.km_final !== null ? (
            <Dado rotulo="Rodado" valor={formatarKm(v.km_final - v.km_inicial)} />
          ) : null}
          {v.iniciada_em ? <Dado rotulo="Iniciada" valor={formatarDataHora(v.iniciada_em)} /> : null}
          {v.data_hora_chegada ? (
            <Dado
              rotulo="Chegada"
              valor={`${formatarDataHora(v.data_hora_chegada)}${v.local_chegada ? ` · ${v.local_chegada}` : ''}`}
            />
          ) : null}
          {operacao === null && status !== 'finalizada' ? (
            <View style={[styles.linha, styles.percursoAcoes]}>
              {status === 'programada' ? (
                <Botao titulo="Iniciar viagem" compacto onPress={() => setOperacao('iniciar')} />
              ) : (
                <>
                  <Botao titulo="Finalizar viagem" compacto onPress={() => setOperacao('finalizar')} />
                  <Botao titulo="Corrigir km" variante="contorno" compacto onPress={() => setCorrigindoKm(true)} />
                </>
              )}
            </View>
          ) : null}
          {status === 'finalizada' ? (
            <View style={[styles.linha, styles.percursoAcoes]}>
              <Botao titulo="Corrigir km" variante="contorno" compacto onPress={() => setCorrigindoKm(true)} />
            </View>
          ) : null}
        </View>
        {operacao ? (
          <Janela
            visivel
            titulo={operacao === 'iniciar' ? 'Iniciar viagem' : 'Finalizar viagem'}
            aoFechar={() => setOperacao(null)}>
            <FormOperacao
              operacao={operacao}
              viagem={v}
              faltaCanhoto={v.exige_canhoto && !dados.documentos.some((d) => d.tipo === 'canhoto')}
              aoConcluir={() => {
                setOperacao(null);
                recarregar();
              }}
              aoCancelar={() => setOperacao(null)}
            />
          </Janela>
        ) : null}
        {corrigindoKm ? (
          <Janela visivel titulo="Corrigir km" subtitulo="Odômetro digitado errado na saída ou na chegada" aoFechar={() => setCorrigindoKm(false)}>
            <FormCorrigirKm
              viagem={v}
              aoConcluir={() => {
                setCorrigindoKm(false);
                recarregar();
              }}
              aoCancelar={() => setCorrigindoKm(false)}
            />
          </Janela>
        ) : null}
        {v.observacoes_finais ? <Text style={styles.suave}>Observações finais: {v.observacoes_finais}</Text> : null}
      </View>

      {/* duas colunas: à esquerda o dinheiro, à direita adiantamento, documentos e paradas */}
      <View style={styles.colunas}>
        <View style={[styles.coluna, styles.colunaLarga]}>
          <BlocoRecebimentos
            viagem={v}
            recebimentos={dados.recebimentos}
            aoGerar={() => executar(() => gerarRecebimentos(v.id))}
          />
          <BlocoRegistros parte="dinheiro" dados={dados} aoErro={setErroAcao} placa={placa} aoLancar={recarregar} />
          <BlocoComplementos
            viagem={v}
            complementos={dados.complementos}
            recebimentos={dados.recebimentos}
            aoLancar={(c) => executar(() => lancarComplementoGestor(v.id, c))}
            aoAtualizar={(id, c) => executar(() => atualizarComplementoGestor(id, c))}
            aoExcluir={(id) => executar(() => excluirComplemento(id))}
          />
        </View>
        <View style={styles.coluna}>
          {/* finalizada com adiantamento: o valor não muda mais e entra na prestação de contas */}
          {status === 'finalizada' && (v.valor_adiantamento > 0 || v.gasto_proprio_bolso > 0) ? (
            <BlocoPrestacao
              viagem={v}
              aoMarcar={(acertado) => executar(() => atualizarViagem(v.id, { adiantamento_acertado: acertado }))}
            />
          ) : (
            <BlocoAdiantamento viagem={v} aoSalvar={(valor) => executar(() => atualizarViagem(v.id, { valor_adiantamento: valor }))} />
          )}
          <BlocoRegistros parte="outros" dados={dados} aoErro={setErroAcao} placa={placa} aoLancar={recarregar} />
        </View>
      </View>
    </Pagina>
  );
}

// "Nunca esconder a composição do valor" (spec do gestor 6.3)
function notaDoFrete({ viagem, complementos }: Detalhe): string | undefined {
  if (complementos.length === 0) return undefined;
  const porTipo = new Map<TipoComplemento, number[]>();
  for (const c of complementos) {
    const tipo = c.tipo as TipoComplemento;
    porTipo.set(tipo, [...(porTipo.get(tipo) ?? []), c.valor]);
  }
  const partes = [...porTipo].map(
    ([tipo, valores]) => `${formatarMoeda(somar(valores))} de ${ROTULO_COMPLEMENTO[tipo].toLowerCase()}`,
  );
  return `Frete base ${formatarMoeda(viagem.valor_frete)}. Inclui ${partes.join(' e ')}.`;
}

function BlocoAdiantamento({ viagem, aoSalvar }: { viagem: Viagem; aoSalvar: (valor: number) => Promise<void> }) {
  const buscar = useCallback(() => sugerirAdiantamento(viagem.origem, viagem.destino), [viagem.origem, viagem.destino]);
  const { dados: sugestao } = useCarregar(buscar);
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(formatarDecimal(viagem.valor_adiantamento));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const travado = viagem.status === 'finalizada';
  const definido = viagem.valor_adiantamento > 0;

  async function salvar() {
    const novo = lerDecimal(valor) ?? 0;
    if (Number.isNaN(novo)) return setErro('Valor inválido.');
    setErro(null);
    setSalvando(true);
    await aoSalvar(novo);
    setSalvando(false);
    setEditando(false);
  }

  const textoSugestao =
    sugestao === undefined
      ? 'Buscando a média da rota…'
      : sugestao?.valor != null
        ? `Sugerido: ${formatarMoeda(sugestao.valor)} · média de ${sugestao.quantidade} ${sugestao.quantidade === 1 ? 'viagem' : 'viagens'} nesta rota`
        : 'Sem histórico nesta rota para sugerir um valor.';

  return (
    <View style={styles.percurso}>
      <View style={styles.cabecalhoCartao}>
        <Text style={styles.percursoRotulo}>Adiantamento ao motorista</Text>
        {!travado && !editando ? (
          <Botao titulo={definido ? 'Alterar' : 'Definir'} variante="contorno" compacto onPress={() => setEditando(true)} />
        ) : null}
      </View>
      <View style={styles.percursoLinha}>
        <Dado rotulo="Valor" valor={definido ? formatarMoeda(viagem.valor_adiantamento) : 'Sem adiantamento'} />
        {definido && viagem.status !== 'programada' ? (
          <>
            <Dado rotulo="Gasto" valor={formatarMoeda(viagem.adiantamento_gasto)} />
            <Dado
              rotulo="Saldo"
              valor={formatarMoeda(viagem.adiantamento_saldo)}
              negativo={(viagem.adiantamento_saldo ?? 0) < 0}
            />
          </>
        ) : null}
      </View>

      {editando ? (
        <Janela visivel titulo="Adiantamento ao motorista" aoFechar={() => setEditando(false)}>
          <View style={estilosAdiant.edicao}>
            <View style={estilosAdiant.campo}>
              <Campo
                rotulo="Novo valor (R$)"
                value={valor}
                onChangeText={(t) => setValor(mascararDecimal(t))}
                keyboardType="numeric"
                inputMode="decimal"
              />
            </View>
            {sugestao?.valor != null ? (
              <Botao
                titulo="Usar o sugerido"
                variante="link"
                compacto
                onPress={() => setValor(formatarDecimal(sugestao.valor))}
              />
            ) : null}
            <Botao titulo="Salvar" compacto onPress={salvar} carregando={salvando} />
            <Botao titulo="Cancelar" variante="link" compacto onPress={() => setEditando(false)} />
          </View>
          {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
          <Text style={estilosAdiant.sugestao}>
            {`${textoSugestao} Se o motorista já iniciou a viagem, o valor novo aparece no app dele.`}
          </Text>
        </Janela>
      ) : null}
    </View>
  );
}

const estilosAdiant = StyleSheet.create({
  edicao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: Espaco.md },
  campo: { width: 200, maxWidth: '100%' },
  sugestao: { fontSize: 13, lineHeight: 19, color: Cores.textoSuave },
});

type PropsComplementos = {
  viagem: Viagem;
  complementos: Complemento[];
  /** para achar a conta a receber de cada complemento ("Ver conta") */
  recebimentos: Recebimento[];
  aoLancar: (c: { tipo: TipoComplemento; valor: number; data: string; descricao: string | null }) => Promise<void>;
  aoAtualizar: (id: string, c: { tipo: TipoComplemento; valor: number; data: string; descricao: string | null }) => Promise<void>;
  aoExcluir: (id: string) => Promise<void>;
};

function BlocoComplementos({ viagem, complementos, recebimentos, aoLancar, aoAtualizar, aoExcluir }: PropsComplementos) {
  const verConta = useVerConta('receber', viagem.id);
  const secaoDaVolta = useSecaoDaVolta();
  const [aberto, setAberto] = useState(false);
  // id do lançamento em edição; null = lançamento novo
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [removendoId, setRemovendoId] = useState<string | null>(null);
  const [tipo, setTipo] = useState<TipoComplemento>('complemento');
  const [valor, setValor] = useState('');
  const [data, setData] = useState(formatarData(hojeIso()));
  const [descricao, setDescricao] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const editavel = viagem.status !== 'finalizada';

  async function lancar() {
    const v = lerDecimal(valor);
    const d = lerData(data);
    if (v === null || Number.isNaN(v) || v <= 0) return setErro('Informe o valor.');
    if (!d) return setErro('Data inválida. Use dia/mês/ano.');
    if (tipo === 'complemento' && !descricao.trim()) {
      return setErro('Descreva o complemento: de onde para onde e o que está levando.');
    }
    setErro(null);
    const dados = { tipo, valor: v, data: d, descricao: descricao.trim() || null };
    if (editandoId) await aoAtualizar(editandoId, dados);
    else await aoLancar(dados);
    fechar();
  }

  function fechar() {
    setValor('');
    setDescricao('');
    setEditandoId(null);
    setAberto(false);
  }

  function editar(c: Complemento) {
    setEditandoId(c.id);
    setTipo(c.tipo as TipoComplemento);
    setValor(formatarDecimal(c.valor));
    setData(formatarData(c.data));
    setDescricao(c.descricao ?? '');
    setErro(null);
    setAberto(true);
  }

  return (
    <SecaoRecolhivel
      titulo="Valores adicionais ao frete"
      subtitulo="complemento"
      abertaInicial={secaoDaVolta === 'complemento'}
      icone={{ nome: 'currency-usd', cor: Cores.primaria }}
      resumo={resumoLista(complementos.length, 'valor adicional', 'valores adicionais', somar(complementos.map((c) => c.valor)))}
      acao={
        editavel && !aberto ? (
          <BotaoIcone icone="plus" rotulo="Lançar valor adicional" onPress={() => setAberto(true)} />
        ) : undefined
      }>
      {complementos.length === 0 ? (
        <Text style={styles.suave}>Nenhum valor adicional lançado.</Text>
      ) : (
        // o que está sendo editado sai da lista enquanto o formulário está aberto
        complementos.filter((c) => c.id !== editandoId).map((c) => {
          // a carga complementar é do motorista: o gestor remove, mas não reescreve
          const podeEditar = editavel && c.origem_lancamento === 'gestor';
          // só o tipo "complemento" vira conta a receber própria (as outras somam ao frete)
          const conta = recebimentos.find((r) => r.complemento_id === c.id);
          return (
            <LinhaItem key={c.id} style={[styles.item, styles.itemBaixo, styles.itemLado]}>
              {/* tocar no lançamento abre a edição */}
              <Pressable
                accessibilityRole={podeEditar ? 'button' : undefined}
                accessibilityLabel={podeEditar ? 'Editar valor adicional' : undefined}
                disabled={!podeEditar}
                onPress={() => editar(c)}
                style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                  styles.itemTexto,
                  styles.itemTextoLado,
                  podeEditar && styles.itemClicavel,
                  podeEditar && (hovered || pressed) && styles.itemClicavelSobre,
                ]}>
                <Text style={styles.texto}>
                  {formatarMoeda(c.valor)} · {ROTULO_COMPLEMENTO[c.tipo as TipoComplemento]}
                  <Text style={styles.suave}>
                    {` · ${formatarData(c.data)}`}
                    {c.cliente_carga_adicional ? ` · ${c.cliente_carga_adicional}` : ''}
                    {c.descricao ? ` · ${c.descricao}` : ''}
                  </Text>
                </Text>
              </Pressable>
              {/* selo e Ver conta/Remover empilhados à direita do texto */}
              <View style={styles.itemDireita}>
                {/* quem lançou o quê fica sempre visível (spec, seção 2) */}
                <Selo tipo={c.origem_lancamento === 'gestor' ? 'info' : 'neutro'}>
                  {c.origem_lancamento === 'gestor' ? 'Lançado pela gestão' : 'Lançado pelo motorista'}
                </Selo>
                {removendoId === c.id ? (
                  <View style={styles.acoesLinha}>
                    <Text style={styles.suave}>Remover?</Text>
                    <Botao titulo="Sim" variante="perigo" mini onPress={() => aoExcluir(c.id).then(() => setRemovendoId(null))} />
                    <Botao titulo="Não" variante="link" mini onPress={() => setRemovendoId(null)} />
                  </View>
                ) : (
                  <View style={styles.acoesLinha}>
                    {conta ? <Botao titulo="Ver conta" variante="link" mini onPress={() => verConta(conta.id, 'complemento')} /> : null}
                    {editavel ? <Botao titulo="Remover" variante="link" mini onPress={() => setRemovendoId(c.id)} /> : null}
                  </View>
                )}
              </View>
            </LinhaItem>
          );
        })
      )}
      {aberto ? (
        <Janela visivel titulo={editandoId ? 'Editar valor adicional' : 'Novo valor adicional'} aoFechar={fechar}>
          <View style={styles.formularioJanela}>
            {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
            <View style={styles.linhaAdicional}>
              <View style={styles.campoCurto}>
                <Seletor rotulo="Tipo" opcoes={TIPOS_DO_GESTOR} valor={tipo} onChange={setTipo} />
              </View>
              <View style={styles.campoCurto}>
                <Campo
                  rotulo="Valor (R$) *"
                  value={valor}
                  onChangeText={(t) => setValor(mascararDecimal(t))}
                  keyboardType="numeric"
                  inputMode="decimal"
                  placeholder="0,00"
                />
              </View>
              <View style={styles.campoCurto}>
                <CampoData rotulo="Data" valor={data} onChange={setData} />
              </View>
            </View>
            <View>
              {tipo === 'complemento' ? (
                <Campo
                  rotulo="Descrição *"
                  value={descricao}
                  onChangeText={setDescricao}
                  placeholder="De onde para onde e o que está levando"
                />
              ) : (
                <Campo rotulo="Observação (opcional)" value={descricao} onChangeText={setDescricao} />
              )}
            </View>
            <Text style={styles.suave}>Soma ao frete total da viagem e à base da comissão.</Text>
            <View style={styles.linha}>
              <Botao titulo={editandoId ? 'Salvar alteração' : 'Lançar'} compacto onPress={lancar} />
              <Botao titulo="Cancelar" variante="link" compacto onPress={fechar} />
            </View>
          </View>
        </Janela>
      ) : null}
    </SecaoRecolhivel>
  );
}

/** Data do acerto no fuso do computador (o banco guarda a hora em UTC; à noite já seria o dia seguinte). */
function dataLocal(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const dois = (n: number) => String(n).padStart(2, '0');
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** Prestação de contas: valores numa linha (como o Percurso) e a situação do acerto no rodapé. */
function BlocoPrestacao({ viagem: v, aoMarcar }: { viagem: Viagem; aoMarcar: (acertado: boolean) => Promise<void> }) {
  const saldo = v.adiantamento_saldo ?? 0;
  return (
    <View style={styles.percurso}>
      <View style={styles.prestacao}>
        <View style={styles.prestacaoValores}>
          <Text style={styles.percursoRotulo}>Prestação de contas do adiantamento</Text>
          <View style={[styles.percursoLinha, styles.prestacaoLinha]}>
            <Dado rotulo="Adiantamento" valor={formatarMoeda(v.valor_adiantamento)} />
            <Dado rotulo="Gasto" valor={formatarMoeda(v.adiantamento_gasto)} />
            <Dado
              rotulo={saldo >= 0 ? 'Saldo a devolver' : 'A reembolsar'}
              valor={formatarMoeda(Math.abs(saldo))}
              negativo={saldo < 0}
            />
            {v.gasto_proprio_bolso > 0 ? <Dado rotulo="Pago do próprio bolso" valor={formatarMoeda(v.gasto_proprio_bolso)} /> : null}
          </View>
        </View>
        {/* situação do acerto à direita, uma coisa embaixo da outra */}
        <View style={styles.prestacaoSituacao}>
          {v.adiantamento_acertado ? (
            <>
              <Selo tipo="sucesso">{`Acertado em ${dataLocal(v.adiantamento_acertado_em)}`}</Selo>
              <Botao titulo="Desfazer" variante="link" mini onPress={() => aoMarcar(false)} />
            </>
          ) : (
            <>
              <Text style={styles.suave}>Ainda não acertado</Text>
              <Botao titulo="Marcar como acertado" compacto onPress={() => aoMarcar(true)} />
            </>
          )}
        </View>
      </View>
      {saldo < 0 || v.gasto_proprio_bolso > 0 ? (
        <Text style={styles.suave}>
          {saldo < 0 ? 'O motorista gastou mais que o adiantamento: a empresa reembolsa a diferença.' : ''}
          {saldo < 0 && v.gasto_proprio_bolso > 0 ? ' ' : ''}
          {v.gasto_proprio_bolso > 0 ? 'O pago do próprio bolso também é reembolsado ao motorista.' : ''}
        </Text>
      ) : null}
    </View>
  );
}

const NOME_DOCUMENTO: Record<string, string> = {
  canhoto: 'Canhoto',
  cte: 'CT-e',
  nota_fiscal: 'Nota fiscal',
  comprovante: 'Comprovante',
  outro: 'Outro documento',
};

const resumoLista = (n: number, um: string, varios: string, total: number, vazio = `Nenhum ${um}`) =>
  n === 0 ? vazio : `${n} ${n === 1 ? um : varios} · ${formatarMoeda(total)}`;

/** Selo com o que ainda falta a empresa pagar ao posto/fornecedor (PIX ou a prazo). */
function seloAPagar(pagamentos: Pagamento[]) {
  const pendentes = pagamentos.filter((p) => !p.pago_em);
  if (pendentes.length === 0) return null;
  return <Selo tipo="aviso">{`${formatarMoeda(somar(pendentes.map((p) => p.valor_final ?? p.valor)))} a pagar`}</Selo>;
}

type PropsRegistros = {
  dados: Detalhe;
  placa: string;
  aoErro: (mensagem: string) => void;
  aoLancar: () => void;
};

type PropsOperacao = {
  operacao: 'iniciar' | 'finalizar';
  viagem: Viagem;
  /** a viagem exige canhoto e ele ainda não foi anexado */
  faltaCanhoto: boolean;
  aoConcluir: () => void;
  aoCancelar: () => void;
};

/** Iniciar (km inicial) ou finalizar (km final, chegada) a viagem pelo painel. */
function FormOperacao({ operacao, viagem, faltaCanhoto, aoConcluir, aoCancelar }: PropsOperacao) {
  const iniciar = operacao === 'iniciar';
  const [km, setKm] = useState('');
  // km final fora do normal que já foi avisado (confirmar = tocar de novo com o mesmo número)
  const [kmConferido, setKmConferido] = useState<number | null>(null);
  const [data, setData] = useState(formatarData(hojeIso()));
  const [local, setLocal] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const { acesso } = useSessao();
  // canhoto anexado aqui mesmo, sem precisar ir ao bloco Documentos
  const [canhoto, setCanhoto] = useState<Anexo | null>(null);
  // já subiu numa tentativa anterior (finalizar falhou depois): não envia de novo
  const [canhotoEnviado, setCanhotoEnviado] = useState(false);
  const pedeCanhoto = !iniciar && faltaCanhoto;

  // Ao iniciar, o km já vem com o último km conhecido do caminhão (o gestor confere e troca se preciso)
  useEffect(() => {
    if (!iniciar || !viagem.veiculo_id) return;
    let ativo = true;
    kmAtualDoVeiculo(viagem.veiculo_id)
      .then((kmAtual) => {
        if (ativo && kmAtual !== null) setKm((atual) => atual || mascararInteiro(String(Math.round(kmAtual))));
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [iniciar, viagem.veiculo_id]);

  async function confirmar() {
    const kmLido = lerDecimal(km);
    const dataIso = lerData(data);
    if (kmLido === null || Number.isNaN(kmLido)) return setErro(iniciar ? 'Informe o km inicial.' : 'Informe o km final.');
    if (!dataIso) return setErro('Data inválida. Use dia/mês/ano.');
    if (!iniciar && viagem.km_inicial !== null && kmLido < viagem.km_inicial) {
      return setErro(`O km final não pode ser menor que o km inicial (${formatarKm(viagem.km_inicial)}).`);
    }
    // km rodado fora do normal: avisa uma vez; tocar de novo com o mesmo número confirma
    const avisoKm = iniciar ? null : avisoKmRodado(viagem.km_inicial, kmLido);
    if (avisoKm && kmConferido !== kmLido) {
      setKmConferido(kmLido);
      return setErro(avisoKm);
    }
    if (pedeCanhoto && !canhotoEnviado && !canhoto) return setErro('Anexe o canhoto: tire a foto ou escolha o arquivo.');
    setErro(null);
    setSalvando(true);
    try {
      if (iniciar) await iniciarViagemGestor(viagem.id, kmLido, dataIso);
      else {
        if (pedeCanhoto && !canhotoEnviado && canhoto && acesso) {
          await enviarDocumentoGestor(acesso.tenantId, viagem.id, 'canhoto', canhoto);
          setCanhotoEnviado(true);
        }
        await finalizarViagemGestor(viagem.id, {
          kmFinal: kmLido,
          dataIso,
          local: local.trim() || null,
          observacoes: observacoes.trim() || null,
        });
      }
      aoConcluir();
    } catch (e) {
      setErro(mensagemDeErro(e));
      setSalvando(false);
    }
  }

  return (
    <View style={styles.formularioJanela}>
      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
      {pedeCanhoto ? (
        canhotoEnviado ? (
          <Aviso tipo="sucesso">Canhoto enviado.</Aviso>
        ) : (
          <CampoAnexo rotulo="Canhoto * (foto ou PDF)" anexo={canhoto} onChange={setCanhoto} />
        )
      ) : null}
      <View style={styles.linhaAdicional}>
        <View style={styles.campoCurto}>
          <Campo
            rotulo={iniciar ? 'Km inicial *' : 'Km final *'}
            value={km}
            onChangeText={(t) => setKm(mascararInteiro(t))}
            keyboardType="number-pad"
            inputMode="numeric"
            placeholder={iniciar ? 'Odômetro na saída' : 'Odômetro na chegada'}
          />
        </View>
        <View style={styles.campoCurto}>
          <CampoData rotulo={iniciar ? 'Data da saída' : 'Data da chegada'} valor={data} onChange={setData} />
        </View>
        {iniciar ? null : (
          <View style={styles.campoLongo}>
            <Campo rotulo="Local de chegada (opcional)" value={local} onChangeText={setLocal} />
          </View>
        )}
      </View>
      {iniciar ? null : (
        <Campo rotulo="Observações finais (opcional)" value={observacoes} onChangeText={setObservacoes} />
      )}
      <View style={styles.linha}>
        <Botao
          titulo={iniciar ? 'Confirmar saída' : 'Finalizar viagem'}
          compacto
          onPress={confirmar}
          carregando={salvando}
        />
        <Botao titulo="Cancelar" variante="link" compacto onPress={aoCancelar} />
      </View>
    </View>
  );
}

/**
 * Corrige km inicial/final de viagem iniciada ou finalizada. O banco refaz o combustível do
 * caminhão e, se o km atual dele veio do km errado, volta para o maior km conhecido.
 */
function FormCorrigirKm({ viagem, aoConcluir, aoCancelar }: { viagem: Viagem; aoConcluir: () => void; aoCancelar: () => void }) {
  const finalizada = viagem.status === 'finalizada';
  const [kmInicial, setKmInicial] = useState(viagem.km_inicial !== null ? mascararInteiro(String(Math.round(viagem.km_inicial))) : '');
  const [kmFinal, setKmFinal] = useState(viagem.km_final !== null ? mascararInteiro(String(Math.round(viagem.km_final))) : '');
  // rodado fora do normal que já foi avisado (confirmar = tocar de novo com os mesmos números)
  const [conferido, setConferido] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const inicialLido = lerDecimal(kmInicial);
  const finalLido = finalizada ? lerDecimal(kmFinal) : null;
  const rodado =
    inicialLido !== null && finalLido !== null && !Number.isNaN(inicialLido) && !Number.isNaN(finalLido)
      ? finalLido - inicialLido
      : null;

  async function salvar() {
    if (inicialLido === null || Number.isNaN(inicialLido)) return setErro('Informe o km inicial.');
    if (finalizada) {
      if (finalLido === null || Number.isNaN(finalLido)) return setErro('Informe o km final.');
      if (finalLido < inicialLido) return setErro('O km final não pode ser menor que o km inicial.');
      const aviso = avisoKmRodado(inicialLido, finalLido);
      const chave = `${inicialLido}-${finalLido}`;
      if (aviso && conferido !== chave) {
        setConferido(chave);
        return setErro(aviso.replace('toque em finalizar de novo', 'toque em salvar de novo'));
      }
    }
    setErro(null);
    setSalvando(true);
    try {
      await atualizarViagem(viagem.id, finalizada ? { km_inicial: inicialLido, km_final: finalLido } : { km_inicial: inicialLido });
      aoConcluir();
    } catch (e) {
      setErro(mensagemDeErro(e));
      setSalvando(false);
    }
  }

  return (
    <View style={styles.formularioJanela}>
      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
      <View style={styles.linhaAdicional}>
        <View style={styles.campoCurto}>
          <Campo
            rotulo="Km inicial *"
            value={kmInicial}
            onChangeText={(t) => setKmInicial(mascararInteiro(t))}
            keyboardType="number-pad"
            inputMode="numeric"
          />
        </View>
        {finalizada ? (
          <View style={styles.campoCurto}>
            <Campo
              rotulo="Km final *"
              value={kmFinal}
              onChangeText={(t) => setKmFinal(mascararInteiro(t))}
              keyboardType="number-pad"
              inputMode="numeric"
            />
          </View>
        ) : null}
      </View>
      {rodado !== null && rodado >= 0 ? <Text style={styles.texto}>Rodado: {formatarKm(rodado)}</Text> : null}
      <Text style={styles.suave}>
        O combustível, a margem e o km atual do caminhão são recalculados ao salvar.
      </Text>
      <View style={styles.linha}>
        <Botao titulo="Salvar" compacto onPress={salvar} carregando={salvando} />
        <Botao titulo="Cancelar" variante="link" compacto onPress={aoCancelar} />
      </View>
    </View>
  );
}

/** "Km inicial" pequeno em cima, valor embaixo */
function Dado({ rotulo, valor, negativo, largo }: { rotulo: string; valor: string; negativo?: boolean; largo?: boolean }) {
  return (
    <View style={[styles.dado, largo && styles.dadoLargo]}>
      <Text style={styles.dadoRotulo}>{rotulo}</Text>
      <Text style={[styles.dadoValor, negativo && styles.negativo]}>{valor}</Text>
    </View>
  );
}

type PropsRecebimentos = { viagem: Viagem; recebimentos: Recebimento[]; aoGerar: () => Promise<void> };

/** Recebimentos da viagem: parcelas da forma de recebimento e complementos (receber é em Financeiro). */
function BlocoRecebimentos({ viagem, recebimentos, aoGerar }: PropsRecebimentos) {
  const [gerando, setGerando] = useState(false);
  const temParcelas = recebimentos.some((r) => r.origem === 'frete');
  const aReceber = recebimentos.filter((r) => !r.recebido_em);
  const total = somar(recebimentos.map((r) => r.valor_final ?? r.valor));

  async function gerar() {
    setGerando(true);
    await aoGerar();
    setGerando(false);
  }
  const verConta = useVerConta('receber', viagem.id);
  const secaoDaVolta = useSecaoDaVolta();

  return (
    <SecaoRecolhivel
      titulo="Recebimentos"
      abertaInicial={secaoDaVolta === 'recebimento'}
      icone={{ nome: 'arrow-down-circle-outline', cor: Cores.primaria }}
      resumo={
        recebimentos.length === 0
          ? viagem.forma_recebimento_id
            ? 'Ainda não gerados'
            : 'Sem forma de recebimento'
          : `${recebimentos.length} ${recebimentos.length === 1 ? 'recebimento' : 'recebimentos'} · ${formatarMoeda(total)}`
      }
      extra={
        aReceber.length > 0 ? (
          <Selo tipo="info">{`${formatarMoeda(somar(aReceber.map((r) => r.valor_final ?? r.valor)))} a receber`}</Selo>
        ) : null
      }
      acao={
        viagem.forma_recebimento_id ? (
          <Botao
            titulo={temParcelas ? 'Gerar de novo' : 'Gerar recebimentos'}
            variante="contorno"
            compacto
            carregando={gerando}
            onPress={gerar}
          />
        ) : undefined
      }>
      {!viagem.forma_recebimento_id ? (
        <Text style={styles.suave}>
          Escolha a forma de recebimento em “Editar viagem”: as parcelas são criadas sozinhas.
        </Text>
      ) : null}
      {temParcelas ? (
        <Text style={styles.suave}>“Gerar de novo” refaz as parcelas ainda não recebidas; as recebidas ficam.</Text>
      ) : null}
      {recebimentos.map((r) => {
        const situacao = situacaoDaConta(r.vencimento, r.recebido_em);
        return (
          <LinhaItem key={r.id} style={[styles.item, styles.itemBaixo]}>
            <View style={styles.itemTexto}>
              <Text style={styles.texto}>
                {`${formatarMoeda(r.valor_final ?? r.valor)} · ${r.descricao}`}
                <Text style={styles.suave}>{r.vencimento ? ` · Vence em ${formatarData(r.vencimento)}` : r.base === 'entrega' ? ' · Vence na entrega' : ' · Sem data'}</Text>
              </Text>
            </View>
            {situacao === 'quitado' ? (
              <Selo tipo="sucesso">{`Recebido em ${formatarData(r.recebido_em)}`}</Selo>
            ) : situacao === 'atrasado' ? (
              <Selo tipo="perigo">Atrasado</Selo>
            ) : (
              <Selo tipo="info">A receber</Selo>
            )}
            <Botao titulo="Ver conta" variante="link" mini onPress={() => verConta(r.id, 'recebimento')} />
          </LinhaItem>
        );
      })}
    </SecaoRecolhivel>
  );
}

/** Abre a conta em Financeiro. Guarda a viagem no endereço para o "voltar" do navegador cair nela de novo. */
function useVerConta(tipo: 'receber' | 'pagar', viagemId: string) {
  const router = useRouter();
  return (conta: string, secao: string) => {
    router.setParams({ viagem: viagemId, secao });
    router.push({ pathname: tipo === 'receber' ? '/gestor/receber' : '/gestor/pagar', params: { conta, secao } });
  };
}

/** Qual lista da viagem começa aberta: a de onde se foi ver a conta. */
function useSecaoDaVolta() {
  return useLocalSearchParams<{ secao?: string }>().secao;
}

/** Situação do pagamento ligado ao lançamento (marcar como pago é em Financeiro > Pagar). */
function SituacaoPagamento({ pagamento, viagemId }: { pagamento: Pagamento | undefined; viagemId: string }) {
  const verConta = useVerConta('pagar', viagemId);
  if (!pagamento) return null;
  const atrasado = situacaoDaConta(pagamento.vencimento, pagamento.pago_em) === 'atrasado';
  return (
    <View style={[styles.linha, styles.situacao]}>
      {pagamento.pago_em ? (
        <Selo tipo="sucesso">{`Pago em ${formatarData(pagamento.pago_em)}`}</Selo>
      ) : (
        <>
          <Selo tipo={atrasado ? 'perigo' : 'aviso'}>
            {pagamento.vencimento ? `A pagar · vence ${formatarData(pagamento.vencimento)}` : 'A pagar'}
          </Selo>
          {pagamento.chave_pix ? <Text selectable style={styles.suave}>{`PIX: ${pagamento.chave_pix}`}</Text> : null}
        </>
      )}
      <Botao titulo="Ver conta" variante="link" mini onPress={() => verConta(pagamento.id, pagamento.origem)} />
    </View>
  );
}

function BlocoRegistros({ parte, dados, placa, aoErro, aoLancar }: PropsRegistros & { parte: 'dinheiro' | 'outros' }) {
  const { viagem, abastecimentos, despesas, paradas, documentos, pagamentos } = dados;
  const secaoDaVolta = useSecaoDaVolta();
  const pagamentoDo = (campo: 'abastecimento_id' | 'despesa_id', id: string) => pagamentos.find((p) => p[campo] === id);
  // qual formulário de lançamento está aberto (um por vez)
  const [aberto, setAberto] = useState<'abastecimento' | 'despesa' | 'documento' | null>(null);
  // lançamento sendo corrigido (abre o mesmo formulário, preenchido)
  const [editando, setEditando] = useState<
    { tipo: 'abastecimento'; item: Abastecimento } | { tipo: 'despesa'; item: Despesa } | null
  >(null);
  // pedindo confirmação para remover
  const [removendoId, setRemovendoId] = useState<string | null>(null);
  const fechar = () => {
    setAberto(null);
    setEditando(null);
  };
  const salvo = () => {
    fechar();
    aoLancar();
  };

  async function remover(tipo: 'abastecimento' | 'despesa', id: string) {
    try {
      if (tipo === 'abastecimento') await excluirAbastecimentoGestor(id);
      else await excluirDespesaGestor(id);
      setRemovendoId(null);
      aoLancar();
    } catch (e) {
      aoErro(mensagemDeErro(e));
    }
  }

  /** Texto do lançamento: tocar abre a edição */
  const textoClicavel = (rotulo: string, aoTocar: () => void, conteudo: ReactNode) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      onPress={aoTocar}
      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
        styles.itemTexto,
        styles.itemClicavel,
        (hovered || pressed) && styles.itemClicavelSobre,
      ]}>
      {conteudo}
    </Pressable>
  );

  /** Remover com confirmação; avisa que a conta a pagar sai junto */
  const acaoRemover = (tipo: 'abastecimento' | 'despesa', id: string, pagamento: Pagamento | undefined) =>
    removendoId === id ? (
      <View style={styles.acoesLinha}>
        <Text style={styles.suave}>{pagamento ? 'Remover? A conta a pagar sai junto.' : 'Remover?'}</Text>
        <Botao titulo="Sim" variante="perigo" mini onPress={() => remover(tipo, id)} />
        <Botao titulo="Não" variante="link" mini onPress={() => setRemovendoId(null)} />
      </View>
    ) : (
      <Botao titulo="Remover" variante="link" mini onPress={() => setRemovendoId(id)} />
    );
  const botaoLancar = (qual: NonNullable<typeof aberto>, titulo: string) => (
    <BotaoIcone icone="plus" rotulo={titulo} onPress={() => setAberto(qual)} />
  );

  async function abrir(caminho: string) {
    try {
      await Linking.openURL(await urlDoArquivo(caminho));
    } catch (e) {
      aoErro(mensagemDeErro(e));
    }
  }
  const comprovante = (caminho: string | null) =>
    caminho ? <Botao titulo="Comprovante" variante="link" mini onPress={() => abrir(caminho)} /> : null;

  return (
    <>
      {parte === 'dinheiro' ? (
        <>
          <SecaoRecolhivel
            titulo="Abastecimentos"
            abertaInicial={secaoDaVolta === 'abastecimento'}
            icone={{ nome: 'gas-station', cor: LARANJA }}
            resumo={resumoLista(abastecimentos.length, 'abastecimento', 'abastecimentos', somar(abastecimentos.map((a) => a.total)))}
            extra={seloAPagar(pagamentos.filter((p) => p.origem === 'abastecimento'))}
            acao={botaoLancar('abastecimento', 'Lançar abastecimento')}>
            {abastecimentos.length === 0 ? <Text style={styles.suave}>Nenhum abastecimento nesta viagem.</Text> : null}
            {abastecimentos.map((a) => (
              <LinhaItem key={a.id} style={[styles.item, styles.itemBaixo]}>
                {textoClicavel(
                  'Editar abastecimento',
                  () => setEditando({ tipo: 'abastecimento', item: a }),
                  <Text style={styles.texto}>
                    {formatarMoeda(a.total)} · {formatarDecimal(a.litros, a.litros % 1 === 0 ? 0 : 3)} L a {formatarDecimal(a.preco_litro, Math.round(a.preco_litro * 10_000) % 10 === 0 ? 3 : 4)}
                    <Text style={styles.suave}>
                      {` · ${formatarData(a.data)} · ${formatarKm(a.km)}`}
                      {a.posto ? ` · ${a.posto}` : ''} · {ROTULO_PAGAMENTO[a.forma_pagamento as FormaPagamento]}
                    </Text>
                  </Text>,
                )}
                {a.tanque_cheio ? <Selo tipo="info">Tanque cheio</Selo> : null}
                {comprovante(a.comprovante_path)}
                <SituacaoPagamento pagamento={pagamentoDo('abastecimento_id', a.id)} viagemId={viagem.id} />
                {acaoRemover('abastecimento', a.id, pagamentoDo('abastecimento_id', a.id))}
              </LinhaItem>
            ))}
          </SecaoRecolhivel>

          <SecaoRecolhivel
            titulo="Despesas"
            abertaInicial={secaoDaVolta === 'despesa'}
            icone={{ nome: 'receipt-text-outline', cor: LARANJA }}
            resumo={resumoLista(despesas.length, 'despesa', 'despesas', somar(despesas.map((d) => d.valor)), 'Nenhuma despesa')}
            extra={seloAPagar(pagamentos.filter((p) => p.origem === 'despesa'))}
            acao={botaoLancar('despesa', 'Lançar despesa')}>
            {despesas.length === 0 ? <Text style={styles.suave}>Nenhuma despesa nesta viagem.</Text> : null}
            {despesas.map((d) => (
              <LinhaItem key={d.id} style={styles.item}>
                {textoClicavel(
                  'Editar despesa',
                  () => setEditando({ tipo: 'despesa', item: d }),
                  <>
                    <Text style={styles.texto}>
                      {d.categoria} · {formatarMoeda(d.valor)}
                    </Text>
                    <Text style={styles.suave}>
                      {formatarData(d.data)} · {ROTULO_PAGAMENTO[d.forma_pagamento as FormaPagamento]}
                      {d.local ? ` · ${d.local}` : ''}
                      {d.descricao ? ` · ${d.descricao}` : ''}
                    </Text>
                  </>,
                )}
                {comprovante(d.comprovante_path)}
                <SituacaoPagamento pagamento={pagamentoDo('despesa_id', d.id)} viagemId={viagem.id} />
                {acaoRemover('despesa', d.id, pagamentoDo('despesa_id', d.id))}
              </LinhaItem>
            ))}
          </SecaoRecolhivel>
        </>
      ) : (
        <>
          <SecaoRecolhivel
            titulo="Documentos"
            icone={{ nome: 'file-document-outline', cor: Cores.textoSuave }}
            resumo={documentos.length === 0 ? 'Nenhum documento' : `${documentos.length} ${documentos.length === 1 ? 'documento' : 'documentos'}`}
            extra={
              documentos.some((d) => d.tipo === 'canhoto') ? <Selo tipo="sucesso">Canhoto enviado</Selo> : null
            }
            acao={botaoLancar('documento', 'Adicionar documento')}>
            {documentos.length === 0 ? <Text style={styles.suave}>Nenhum documento enviado.</Text> : null}
            {documentos.map((d) => (
              <LinhaItem key={d.id} style={styles.item}>
                <View style={styles.itemTexto}>
                  <Text style={styles.texto}>{NOME_DOCUMENTO[d.tipo] ?? d.tipo}</Text>
                  <Text style={styles.suave}>Enviado em {formatarDataHora(d.enviado_em)}</Text>
                </View>
                <Botao titulo="Abrir" variante="link" compacto onPress={() => abrir(d.arquivo_path)} />
              </LinhaItem>
            ))}
          </SecaoRecolhivel>

          {paradas.length > 0 ? (
            <SecaoRecolhivel titulo="Paradas" icone={{ nome: 'map-marker-outline', cor: Cores.textoSuave }} resumo={`${paradas.length} ${paradas.length === 1 ? 'parada' : 'paradas'}`}>
              {paradas.map((p) => (
                <LinhaItem key={p.id} style={styles.item}>
                  <View style={styles.itemTexto}>
                    <Text style={styles.texto}>
                      {p.local_nome} {p.avaliacao_estrelas ? '★'.repeat(p.avaliacao_estrelas) + '☆'.repeat(5 - p.avaliacao_estrelas) : ''}
                    </Text>
                    <Text style={styles.suave}>
                      {p.tipo} · {formatarDataHora(p.data_hora)}
                      {p.comentario ? ` · ${p.comentario}` : ''}
                    </Text>
                  </View>
                </LinhaItem>
              ))}
            </SecaoRecolhivel>
          ) : null}
        </>
      )}

      {aberto === 'abastecimento' ? (
        <Janela visivel titulo="Novo abastecimento" aoFechar={fechar}>
          <FormAbastecimentoGestor viagem={viagem} placa={placa} aoSalvar={salvo} aoCancelar={fechar} />
        </Janela>
      ) : null}
      {aberto === 'despesa' ? (
        <Janela visivel titulo="Nova despesa" aoFechar={fechar}>
          <FormDespesaGestor viagem={viagem} aoSalvar={salvo} aoCancelar={fechar} />
        </Janela>
      ) : null}
      {editando?.tipo === 'abastecimento' ? (
        <Janela visivel titulo="Editar abastecimento" aoFechar={fechar}>
          <FormAbastecimentoGestor viagem={viagem} placa={placa} abastecimento={editando.item} aoSalvar={salvo} aoCancelar={fechar} />
        </Janela>
      ) : null}
      {editando?.tipo === 'despesa' ? (
        <Janela visivel titulo="Editar despesa" aoFechar={fechar}>
          <FormDespesaGestor viagem={viagem} despesa={editando.item} aoSalvar={salvo} aoCancelar={fechar} />
        </Janela>
      ) : null}
      {aberto === 'documento' ? (
        <Janela visivel titulo="Adicionar documento" aoFechar={fechar}>
          <FormDocumentoGestor viagem={viagem} aoSalvar={salvo} aoCancelar={fechar} />
        </Janela>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Espaco.md },
  formularioJanela: { gap: Espaco.md },
  acoesLinha: { flexDirection: 'row', alignItems: 'center', gap: Espaco.xs },
  cabecalhoCartao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Espaco.md },
  acoesTopo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Espaco.sm },
  // seções: coluna do dinheiro mais larga; abaixo de ~900 px viram uma coluna só
  colunas: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: Espaco.lg },
  coluna: { flexGrow: 2, flexBasis: 360, minWidth: 0, gap: Espaco.lg },
  colunaLarga: { flexGrow: 3, flexBasis: 520 },
  quadro: {
    gap: Espaco.md,
    paddingHorizontal: Espaco.lg,
    paddingVertical: Espaco.md,
    borderWidth: 1,
    borderColor: Cores.borda,
    borderRadius: Raio.md,
    backgroundColor: Cores.branco,
  },
  quadroTopo: { flexDirection: 'row', alignItems: 'center', gap: Espaco.md },
  dados: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Espaco.xl, rowGap: Espaco.md },
  // valores adicionais: valor e data estreitos, a descrição ocupa o resto
  linhaAdicional: { flexDirection: 'row', flexWrap: 'wrap', gap: Espaco.md },
  campoCurto: { flexGrow: 1, flexBasis: 140, maxWidth: 200 },
  campoLongo: { flexGrow: 1, flexBasis: 260, minWidth: 0 },
  percurso: {
    gap: Espaco.sm,
    paddingHorizontal: Espaco.lg,
    paddingVertical: Espaco.md,
    borderWidth: 1,
    borderColor: Cores.borda,
    borderRadius: Raio.md,
    backgroundColor: Cores.branco,
  },
  percursoLinha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: Espaco.xl, rowGap: Espaco.sm },
  percursoRotulo: { fontSize: 16, fontWeight: '700', color: Cores.texto },
  percursoAcoes: { marginLeft: 'auto' },
  prestacao: { flexDirection: 'row', alignItems: 'flex-start', gap: Espaco.md },
  prestacaoValores: { flexGrow: 1, flexShrink: 1, minWidth: 0, gap: Espaco.sm },
  prestacaoLinha: { columnGap: Espaco.lg },
  prestacaoSituacao: { flexShrink: 0, alignItems: 'flex-end', gap: Espaco.xs },
  confirmarExclusao: {
    gap: Espaco.sm,
    marginTop: Espaco.sm,
    padding: Espaco.md,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: Raio.md,
    backgroundColor: '#FEF2F2',
  },
  confirmarTitulo: { fontSize: 15, fontWeight: '700', color: '#991B1B' },
  confirmarTexto: { fontSize: 13, color: Cores.texto },
  dado: { gap: 1, flexShrink: 1 },
  dadoLargo: { flexBasis: 220, flexGrow: 1, maxWidth: 360 },
  dadoRotulo: { fontSize: 11, fontWeight: '600', letterSpacing: 0.4, textTransform: 'uppercase', color: Cores.textoSuave },
  dadoValor: { fontSize: 15, fontWeight: '600', color: Cores.texto },
  negativo: { color: Cores.perigo },
  // no celular a situação do pagamento quebra linha em vez de passar da borda
  situacao: { flexShrink: 1, maxWidth: '100%' },
  texto: { fontSize: 14, color: Cores.texto },
  suave: { fontSize: 13, color: Cores.textoSuave },
  formulario: { gap: Espaco.md, paddingBottom: Espaco.md, borderBottomWidth: 1, borderBottomColor: Cores.borda },
  item: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Espaco.md,
    paddingVertical: Espaco.sm,
    borderTopWidth: 1,
    borderTopColor: Cores.borda,
  },
  itemBaixo: { paddingVertical: 2 },
  itemTexto: { flex: 1, minWidth: 200, gap: 2 },
  itemLado: { flexWrap: 'nowrap', alignItems: 'flex-start' },
  itemTextoLado: { minWidth: 0 },
  itemDireita: { alignItems: 'flex-end', gap: 2, flexShrink: 0 },
  itemClicavel: { cursor: 'pointer', borderRadius: Raio.sm, paddingHorizontal: Espaco.xs, marginHorizontal: -Espaco.xs },
  // a linha inteira já destaca (LinhaItem); o texto que abre a edição só escurece um pouco
  itemClicavelSobre: { opacity: 0.8 },
  linhaItem: { paddingHorizontal: Espaco.sm, marginHorizontal: -Espaco.sm, borderRadius: Raio.sm },
  linhaItemSobre: { backgroundColor: Cores.destaque },
});

/**
 * Linha de lançamento: destaca a linha inteira ao passar o mouse (igual às tabelas do painel).
 * Usa mouseenter/mouseleave do navegador: o "hover" do Pressable some quando o mouse entra no
 * botão de dentro da linha (o texto que abre a edição).
 */
function LinhaItem({ style, children }: { style: StyleProp<ViewStyle>; children: ReactNode }) {
  const [sobre, setSobre] = useState(false);
  const ref = useRef<View>(null);
  useEffect(() => {
    const el = ref.current as unknown as HTMLElement | null;
    if (Platform.OS !== 'web' || !el?.addEventListener) return;
    const entrar = () => setSobre(true);
    const sair = () => setSobre(false);
    el.addEventListener('mouseenter', entrar);
    el.addEventListener('mouseleave', sair);
    return () => {
      el.removeEventListener('mouseenter', entrar);
      el.removeEventListener('mouseleave', sair);
    };
  }, []);
  return (
    <View ref={ref} style={[style, styles.linhaItem, sobre && styles.linhaItemSobre]}>
      {children}
    </View>
  );
}
