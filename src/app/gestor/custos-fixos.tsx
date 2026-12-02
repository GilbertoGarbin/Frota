import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Pagina } from '@/components/gestor/pagina';
import { Aviso } from '@/components/ui/aviso';
import { Botao } from '@/components/ui/botao';
import { Campo } from '@/components/ui/campo';
import { CampoData } from '@/components/ui/campo-data';
import { CartaoResumo, Grade, Secao } from '@/components/ui/cartao';
import { Janela } from '@/components/ui/janela';
import { LinhaForm } from '@/components/ui/linha-form';
import { Mensagem, type ConteudoMensagem } from '@/components/ui/mensagem';
import { Segmentado } from '@/components/ui/segmentado';
import { Seletor } from '@/components/ui/seletor';
import { Selo } from '@/components/ui/selo';
import { Tabela, type Coluna } from '@/components/ui/tabela';
import { Cores, Espaco, Raio } from '@/constants/tema';
import { useCarregar } from '@/hooks/use-carregar';
import {
  CATEGORIAS_CUSTO_FIXO,
  excluirCustoFixo,
  foraDoCustoGeral,
  listarCustosFixos,
  listarForaDoCustoGeral,
  rotuloCategoriaCustoFixo,
  salvarCustoFixo,
  tirarDoCustoGeral,
  voltarAoCustoGeral,
  type CategoriaCustoFixo,
  type CustoFixo,
} from '@/services/gestao.service';
import { listarVeiculos, type Veiculo } from '@/services/veiculos.service';
import { emCentavos, emReais, somar } from '@/utils/dinheiro';
import { mensagemDeErro } from '@/utils/erros';
import {
  formatarData,
  formatarDecimal,
  formatarMoeda,
  hojeIso,
  lerData,
  lerDecimal,
  mascararDecimal,
  mesAtual,
  periodoDoMes,
  rotuloMes,
  type Mes,
} from '@/utils/formato';

const GERAL = 'geral';
const TODOS = 'todos';
const CAMINHOES = 'caminhoes';

const PERIODICIDADE = [
  { valor: 'mensal', rotulo: 'Mensal' },
  { valor: 'anual', rotulo: 'Anual' },
] as const;
type Periodicidade = (typeof PERIODICIDADE)[number]['valor'];

const COR_TOTAL = '#EC4899'; // a mesma dos custos fixos no gráfico do Financeiro
const COR_CAMINHOES = '#D97706';
const COR_GERAL = '#8B5CF6';

/** O custo vale no mês? (compara por mês, como o banco faz no resumo financeiro) */
function vigenteNoMes(custo: CustoFixo, inicioMes: string, fimMes: string): boolean {
  return custo.inicio.slice(0, 7) <= fimMes.slice(0, 7) && (!custo.fim || custo.fim.slice(0, 7) >= inicioMes.slice(0, 7));
}

async function carregarTela() {
  const [custos, veiculos, fora] = await Promise.all([listarCustosFixos(), listarVeiculos(), listarForaDoCustoGeral()]);
  return { custos, veiculos, fora };
}

// Custos Fixos — o que o caminhão custa mesmo parado: de um caminhão (parcela, seguro, IPVA…)
// ou geral da transportadora (contador, escritório…), dividido igualmente entre os caminhões ativos
// (menos os que o gestor tirou da divisão, a partir do mês em que tirou).
export default function CustosFixos() {
  const { dados, erro, recarregar } = useCarregar(carregarTela);
  const [editando, setEditando] = useState<CustoFixo | null | undefined>(undefined);
  // janela por cima com a lista de custos: de um caminhão (id), do geral (GERAL),
  // de todos os caminhões (CAMINHOES) ou todos (TODOS)
  const [detalhe, setDetalhe] = useState<string | null>(null);
  // custo novo aberto pela janela de detalhe já vem com o caminhão dela
  const [veiculoDoNovo, setVeiculoDoNovo] = useState<string | null>(null);

  const custos = dados?.custos ?? [];
  const veiculos = dados?.veiculos ?? [];
  const fora = dados?.fora ?? [];
  const ativos = veiculos.filter((v) => v.status !== 'inativo');
  const placaDe = (id: string | null) => (id ? (veiculos.find((v) => v.id === id)?.placa ?? '—') : null);

  const mes = mesAtual();
  const { inicio, fim } = periodoDoMes(mes);
  const vigentes = custos.filter((c) => vigenteNoMes(c, inicio, fim));
  const doGeral = vigentes.filter((c) => !c.veiculo_id);
  const dosCaminhoes = vigentes.filter((c) => c.veiculo_id);
  const totalGeral = somar(doGeral.map((c) => c.valor_mensal));
  const totalCaminhoes = somar(dosCaminhoes.map((c) => c.valor_mensal));
  // quem divide o custo geral neste mês: ativos que não foram tirados da divisão
  const foraNoMes = (id: string) => foraDoCustoGeral(fora, id, inicio);
  const participantes = ativos.filter((v) => !foraNoMes(v.id));
  // só para exibir; a conta que vale (no resultado por placa) é feita no banco
  const parteGeral =
    participantes.length > 0 ? emReais(Math.round(emCentavos(totalGeral) / participantes.length)) : 0;

  // um cartão por caminhão ativo (e pelo inativo que ainda tem custo próprio no mês)
  const porCaminhao = veiculos
    .map((v) => {
      const ativo = v.status !== 'inativo';
      const proprio = somar(dosCaminhoes.filter((c) => c.veiculo_id === v.id).map((c) => c.valor_mensal));
      const geral = ativo && !foraNoMes(v.id) ? parteGeral : 0;
      return { veiculo: v, proprio, geral, total: somar([proprio, geral]), mostrar: ativo || proprio > 0 };
    })
    .filter((x) => x.mostrar);

  // tudo numa linha só por registro, para caber mais na janela
  const todasColunas: Coluna<CustoFixo>[] = [
    {
      titulo: 'Descrição',
      flex: 2,
      celula: (c) => (
        <Text style={styles.forte} numberOfLines={1}>
          {c.descricao}
          <Text style={styles.suave}>{`  ·  ${rotuloCategoriaCustoFixo(c.categoria)}`}</Text>
        </Text>
      ),
    },
    {
      titulo: 'Caminhão',
      largura: 120,
      celula: (c) => {
        const placa = placaDe(c.veiculo_id);
        return (
          <View style={[styles.chip, placa ? styles.chipCaminhao : styles.chipGeral]}>
            <MaterialCommunityIcons
              name={placa ? 'truck-outline' : 'office-building-outline'}
              size={14}
              color={placa ? COR_CAMINHOES : COR_GERAL}
            />
            <Text style={[styles.chipTexto, placa ? styles.chipTextoCaminhao : styles.chipTextoGeral]}>{placa ?? 'Geral'}</Text>
          </View>
        );
      },
    },
    {
      titulo: 'Por mês',
      largura: 230,
      celula: (c) => (
        <Text style={styles.forte} numberOfLines={1}>
          {formatarMoeda(c.valor_mensal)}
          {c.periodicidade === 'anual' && c.valor_anual != null ? (
            <Text style={styles.suave}>{`  (${formatarMoeda(c.valor_anual)}/ano)`}</Text>
          ) : null}
        </Text>
      ),
    },
    {
      titulo: 'Vigência',
      largura: 170,
      celula: (c) => `${formatarData(c.inicio).slice(3)} até ${c.fim ? formatarData(c.fim).slice(3) : 'sem fim'}`,
    },
    {
      titulo: 'Situação',
      largura: 130,
      celula: (c) =>
        vigenteNoMes(c, inicio, fim) ? <Selo tipo="sucesso">Vigente</Selo> : <Selo tipo="neutro">Fora do mês</Selo>,
    },
  ];

  // o que a janela mostra em cada caso
  const janela = (() => {
    if (detalhe === null) return null;
    // na lista de um caminhão (ou só do geral) a coluna Caminhão seria sempre igual
    const semCaminhao = todasColunas.filter((c) => c.titulo !== 'Caminhão');
    if (detalhe === TODOS || detalhe === CAMINHOES) {
      const lista = detalhe === TODOS ? custos : custos.filter((c) => c.veiculo_id);
      return {
        titulo: detalhe === TODOS ? 'Todos os custos fixos' : 'Custos fixos ligados aos caminhões',
        subtitulo: undefined,
        lista,
        colunas: todasColunas,
        parteGeral: null,
        veiculo: null,
        foraDesde: null,
        veiculoDoNovo: null,
        tituloNovo: '+ Novo custo fixo',
      };
    }
    if (detalhe === GERAL) {
      const lista = custos.filter((c) => !c.veiculo_id);
      const foraDaDivisao = ativos.filter((v) => foraNoMes(v.id)).map((v) => v.placa);
      return {
        titulo: 'Custos fixos gerais',
        subtitulo:
          'Da transportadora inteira, divididos igualmente entre os caminhões ativos' +
          (foraDaDivisao.length ? ` (fora da divisão neste mês: ${foraDaDivisao.join(', ')})` : ''),
        lista,
        colunas: semCaminhao,
        parteGeral: null,
        veiculo: null,
        foraDesde: null,
        veiculoDoNovo: GERAL,
        tituloNovo: '+ Custo geral',
      };
    }
    const veiculo = veiculos.find((v) => v.id === detalhe);
    const lista = custos.filter((c) => c.veiculo_id === detalhe);
    const geral = porCaminhao.find((x) => x.veiculo.id === detalhe)?.geral ?? 0;
    return {
      titulo: `Custos fixos · ${veiculo?.placa ?? ''}`,
      subtitulo: veiculo?.modelo,
      lista,
      colunas: semCaminhao,
      parteGeral: totalGeral > 0 && veiculo?.status !== 'inativo' ? geral : null,
      veiculo: veiculo ?? null,
      // desde quando o caminhão está fora da divisão (registro que cobre o mês atual)
      foraDesde: fora.find((f) => f.veiculo_id === detalhe && f.inicio <= inicio && (!f.fim || f.fim >= inicio))?.inicio ?? null,
      veiculoDoNovo: detalhe,
      tituloNovo: `+ Custo para ${veiculo?.placa ?? 'o caminhão'}`,
    };
  })();

  return (
    <Pagina
      titulo="Custos Fixos"
      acao={<Botao titulo="+ Novo custo fixo" compacto onPress={() => setEditando(null)} />}>
      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
      {dados ? (
        <>
          <Grade>
            <CartaoResumo
              rotulo={`Total por mês · ${rotuloMes(mes)}`}
              cor={COR_TOTAL}
              valor={formatarMoeda(somar(vigentes.map((c) => c.valor_mensal)))}
              detalhe={`${vigentes.length} custo(s) vigente(s) · toque para ver todos`}
              onPress={() => setDetalhe(TODOS)}
            />
            <CartaoResumo
              rotulo="Ligados aos caminhões"
              cor={COR_CAMINHOES}
              apagado={totalCaminhoes === 0}
              valor={formatarMoeda(totalCaminhoes)}
              detalhe={`${dosCaminhoes.length} custo(s) · parcela, seguro, IPVA…`}
              onPress={() => setDetalhe(CAMINHOES)}
            />
            <CartaoResumo
              rotulo="Geral da transportadora"
              cor={COR_GERAL}
              apagado={totalGeral === 0}
              valor={formatarMoeda(totalGeral)}
              detalhe={
                participantes.length > 0
                  ? `${formatarMoeda(parteGeral)} para cada caminhão (${participantes.length})`
                  : 'Nenhum caminhão ativo para dividir'
              }
              onPress={() => setDetalhe(GERAL)}
            />
          </Grade>

          {porCaminhao.length > 0 ? (
            <Secao titulo={`Quanto cada caminhão custa parado · ${rotuloMes(mes)}`}>
              <View style={styles.caminhoes}>
                {porCaminhao.map(({ veiculo, proprio, geral, total }) => {
                  // proporção próprio × geral para a barrinha (só desenho)
                  const fracao = total > 0 ? proprio / total : 0;
                  return (
                    <Pressable
                      key={veiculo.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${veiculo.placa}: ${formatarMoeda(total)} por mês. Ver os custos deste caminhão`}
                      onPress={() => setDetalhe(veiculo.id)}
                      style={({ hovered, pressed }) => [styles.caminhao, (hovered || pressed) && styles.caminhaoSobre]}>
                      <View style={styles.caminhaoTopo}>
                        <View style={styles.caminhaoIcone}>
                          <MaterialCommunityIcons name="truck-outline" size={18} color={Cores.primaria} />
                        </View>
                        <View style={styles.caminhaoNome}>
                          <Text style={styles.placa}>{veiculo.placa}</Text>
                          <Text style={styles.suave} numberOfLines={1}>
                            {veiculo.modelo}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.caminhaoTotal, total === 0 && styles.zerado]}>{formatarMoeda(total)}</Text>
                      <View style={styles.barra}>
                        {total > 0 ? (
                          <>
                            <View style={[styles.barraParte, { flex: fracao, backgroundColor: COR_CAMINHOES }]} />
                            <View style={[styles.barraParte, { flex: 1 - fracao, backgroundColor: COR_GERAL }]} />
                          </>
                        ) : null}
                      </View>
                      <View style={styles.legenda}>
                        <Text style={styles.suave}>
                          <Text style={styles.pontoCaminhao}>● </Text>
                          Próprio {formatarMoeda(proprio)}
                        </Text>
                        <Text style={styles.suave}>
                          <Text style={styles.pontoGeral}>● </Text>
                          Geral {formatarMoeda(geral)}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.suave}>Toque num caminhão ou num dos cartões acima para ver a lista de custos.</Text>
            </Secao>
          ) : null}
          {custos.length === 0 ? <Aviso tipo="info">Nenhum custo fixo cadastrado ainda.</Aviso> : null}
        </>
      ) : erro ? null : (
        <ActivityIndicator color={Cores.primaria} />
      )}
      {janela && dados ? (
        <DetalheCustos
          {...janela}
          totalGeral={totalGeral}
          custosGerais={doGeral}
          caminhoesNaDivisao={participantes.length}
          mes={mes}
          aoMudarDivisao={recarregar}
          vigenteNoMes={(c) => vigenteNoMes(c, inicio, fim)}
          aoEditar={setEditando}
          aoNovo={() => {
            setVeiculoDoNovo(janela.veiculoDoNovo);
            setEditando(null);
          }}
          aoVerGeral={() => setDetalhe(GERAL)}
          aoFechar={() => setDetalhe(null)}
        />
      ) : null}
      {editando !== undefined ? (
        <FormCustoFixo
          custo={editando}
          veiculos={veiculos}
          veiculoInicial={editando ? null : veiculoDoNovo}
          aoFechar={(salvou) => {
            setEditando(undefined);
            setVeiculoDoNovo(null);
            if (salvou) recarregar();
          }}
        />
      ) : null}
    </Pagina>
  );
}

type PropsDetalhe = {
  titulo: string;
  subtitulo?: string;
  lista: CustoFixo[];
  colunas: Coluna<CustoFixo>[];
  /** parte do custo geral que cabe ao caminhão (só na janela de um caminhão ativo) */
  parteGeral: number | null;
  /** caminhão da janela (só na janela de um caminhão) */
  veiculo: Veiculo | null;
  /** 1º dia do mês em que o caminhão saiu da divisão do custo geral (nulo = participa) */
  foraDesde: string | null;
  tituloNovo: string;
  totalGeral: number;
  /** custos gerais vigentes no mês (o que forma a parte do custo geral) */
  custosGerais: CustoFixo[];
  caminhoesNaDivisao: number;
  mes: Mes;
  vigenteNoMes: (c: CustoFixo) => boolean;
  aoEditar: (c: CustoFixo) => void;
  aoNovo: () => void;
  aoVerGeral: () => void;
  aoMudarDivisao: () => void;
  aoFechar: () => void;
};

/** Janela por cima da página com a lista de custos (de um caminhão, do geral ou de todos). */
function DetalheCustos({
  titulo,
  subtitulo,
  lista,
  colunas,
  parteGeral,
  veiculo,
  foraDesde,
  tituloNovo,
  totalGeral,
  custosGerais,
  caminhoesNaDivisao,
  mes,
  vigenteNoMes: vigente,
  aoEditar,
  aoNovo,
  aoVerGeral,
  aoMudarDivisao,
  aoFechar,
}: PropsDetalhe) {
  // vigentes primeiro, depois os encerrados/futuros
  const ordenados = [...lista].sort((a, b) => Number(vigente(b)) - Number(vigente(a)));
  const [confirmando, setConfirmando] = useState(false);
  const [mudando, setMudando] = useState(false);
  const [mensagem, setMensagem] = useState<ConteudoMensagem | null>(null);

  // de onde vem a parte do custo geral: "Contador R$ 900,00 · Sistema R$ 100,00"
  const composicao = custosGerais.map((c) => `${c.descricao} ${formatarMoeda(c.valor_mensal)}`).join('  ·  ');
  const caminhoes = (n: number) => `${n} ${n === 1 ? 'caminhão' : 'caminhões'}`;
  // como fica a divisão se o caminhão sair (ou voltar)
  const nDepois = foraDesde ? caminhoesNaDivisao + 1 : caminhoesNaDivisao - 1;
  const parteDepois = nDepois > 0 ? emReais(Math.round(emCentavos(totalGeral) / nDepois)) : 0;
  const mudarDivisao = async () => {
    if (!veiculo) return;
    setMensagem(null);
    setMudando(true);
    try {
      await (foraDesde ? voltarAoCustoGeral(veiculo.id) : tirarDoCustoGeral(veiculo.id));
      setConfirmando(false);
      aoMudarDivisao();
    } catch (e) {
      setMensagem({ titulo: 'Não foi possível mudar a divisão', texto: mensagemDeErro(e) });
    }
    setMudando(false);
  };

  return (
    <Janela visivel largura={1100} titulo={titulo} subtitulo={subtitulo} aoFechar={aoFechar}>
      <Tabela
        aoTocar={aoEditar}
        colunas={colunas}
        itens={ordenados}
        chave={(c) => c.id}
        vazio="Nenhum custo fixo aqui ainda."
        larguraMinima={0}
      />

      {parteGeral !== null ? (
        <Pressable
          accessibilityRole="button"
          onPress={aoVerGeral}
          style={({ hovered, pressed }) => [
            styles.itemGeral,
            foraDesde && styles.itemFora,
            (hovered || pressed) && styles.itemSobre,
          ]}>
          <MaterialCommunityIcons name="office-building-outline" size={18} color={foraDesde ? Cores.textoSuave : COR_GERAL} />
          <View style={styles.itemTextos}>
            <Text style={styles.forte}>
              {foraDesde ? 'Fora do custo geral' : '+ Parte do custo geral'}
              {composicao ? <Text style={styles.composicao}>{`  ·  ${composicao}`}</Text> : null}
            </Text>
            <Text style={styles.suave}>
              {foraDesde
                ? `Desde ${rotuloMes({ ano: Number(foraDesde.slice(0, 4)), mes: Number(foraDesde.slice(5, 7)) })}: os ${formatarMoeda(totalGeral)} são divididos entre os outros ${caminhoes(caminhoesNaDivisao)}`
                : `${formatarMoeda(totalGeral)} ÷ ${caminhoes(caminhoesNaDivisao)} · toque para ver os gerais`}
            </Text>
          </View>
          <Text style={[styles.forte, foraDesde && styles.riscado]}>{formatarMoeda(foraDesde ? 0 : parteGeral)}</Text>
          <MaterialCommunityIcons name="chevron-right" size={20} color={Cores.textoSuave} />
        </Pressable>
      ) : null}

      {parteGeral !== null && veiculo ? (
        <>
          <Mensagem mensagem={mensagem} aoFechar={() => setMensagem(null)} />
          {confirmando ? (
            <View style={styles.confirmacao}>
              <Text style={styles.texto}>
                {foraDesde
                  ? `A partir de ${rotuloMes(mes)}, ${veiculo.placa} volta a dividir o custo geral: ${formatarMoeda(totalGeral)} ÷ ${caminhoes(nDepois)} = ${formatarMoeda(parteDepois)} para cada um.`
                  : `A partir de ${rotuloMes(mes)}, os ${formatarMoeda(totalGeral)} do custo geral passam a ser divididos só entre os outros ${caminhoes(nDepois)}: ${formatarMoeda(parteDepois)} para cada um. ${veiculo.placa} fica sem essa parte.`}
              </Text>
              <Text style={styles.suave}>Os meses anteriores não mudam.</Text>
              <View style={styles.botoes}>
                <Botao titulo="Confirmar" compacto carregando={mudando} onPress={mudarDivisao} />
                <Botao titulo="Cancelar" variante="link" onPress={() => setConfirmando(false)} />
              </View>
            </View>
          ) : foraDesde ? (
            <Botao titulo={`Voltar a dividir com ${veiculo.placa}`} variante="link" onPress={() => setConfirmando(true)} />
          ) : caminhoesNaDivisao > 1 ? (
            <Botao titulo={`Tirar ${veiculo.placa} do custo geral`} variante="link" onPress={() => setConfirmando(true)} />
          ) : null}
        </>
      ) : null}

      <View style={styles.botoes}>
        <Botao titulo={tituloNovo} onPress={aoNovo} />
        <Botao titulo="Fechar" variante="link" onPress={aoFechar} />
      </View>
    </Janela>
  );
}

type PropsForm = {
  custo: CustoFixo | null;
  veiculos: Veiculo[];
  veiculoInicial: string | null;
  aoFechar: (salvou: boolean) => void;
};

function FormCustoFixo({ custo, veiculos, veiculoInicial, aoFechar }: PropsForm) {
  const [veiculoId, setVeiculoId] = useState<string>(custo?.veiculo_id ?? veiculoInicial ?? GERAL);
  const [categoria, setCategoria] = useState<CategoriaCustoFixo | null>((custo?.categoria as CategoriaCustoFixo) ?? null);
  const [descricao, setDescricao] = useState(custo?.descricao ?? '');
  const [periodicidade, setPeriodicidade] = useState<Periodicidade>((custo?.periodicidade as Periodicidade) ?? 'mensal');
  const [valor, setValor] = useState(
    custo ? formatarDecimal(custo.periodicidade === 'anual' && custo.valor_anual != null ? custo.valor_anual : custo.valor_mensal) : '',
  );
  const [inicio, setInicio] = useState(formatarData(custo?.inicio ?? `${hojeIso().slice(0, 7)}-01`));
  const [fim, setFim] = useState(formatarData(custo?.fim));
  const [mensagem, setMensagem] = useState<ConteudoMensagem | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [confirmandoExcluir, setConfirmandoExcluir] = useState(false);

  const opcoesVeiculo = [
    { valor: GERAL, rotulo: 'Geral da transportadora' },
    ...veiculos
      .filter((v) => v.status !== 'inativo' || v.id === custo?.veiculo_id)
      .map((v) => ({ valor: v.id, rotulo: `${v.placa} · ${v.modelo}` })),
  ];
  const opcoesCategoria = CATEGORIAS_CUSTO_FIXO.map((c) => ({ valor: c.valor, rotulo: c.rotulo }));
  const ajudaCategoria = CATEGORIAS_CUSTO_FIXO.find((c) => c.valor === categoria)?.ajuda || undefined;

  const valorLido = lerDecimal(valor);
  const valorValido = valorLido !== null && !Number.isNaN(valorLido) && valorLido > 0;
  // prévia; o banco guarda o mesmo arredondamento (valor anual ÷ 12, ao centavo)
  const porMes = periodicidade === 'anual' && valorValido ? emReais(Math.round(emCentavos(valorLido) / 12)) : null;

  function aoEscolherCategoria(c: CategoriaCustoFixo) {
    setCategoria(c);
    if (c === 'ipva_licenciamento') setPeriodicidade('anual');
  }

  async function executar(acao: () => Promise<void>) {
    setMensagem(null);
    setSalvando(true);
    try {
      await acao();
      aoFechar(true);
    } catch (e) {
      setMensagem({ titulo: 'Não foi possível salvar', texto: mensagemDeErro(e) });
      setSalvando(false);
    }
  }

  function aoSalvar() {
    const faltam = [!descricao.trim() && 'Descrição', !categoria && 'Categoria', !valorValido && 'Valor'].filter(
      (x): x is string => !!x,
    );
    if (faltam.length) return setMensagem({ titulo: 'Preencha os campos obrigatórios', itens: faltam });
    const inicioIso = lerData(inicio);
    const fimIso = lerData(fim);
    if (!inicioIso) return setMensagem({ titulo: 'Confira as datas', texto: 'Data de início inválida. Use dia/mês/ano.' });
    if (fimIso === undefined) return setMensagem({ titulo: 'Confira as datas', texto: 'Data de fim inválida. Use dia/mês/ano.' });
    if (fimIso && fimIso < inicioIso) return setMensagem({ titulo: 'Confira as datas', texto: 'O fim não pode ser antes do início.' });
    executar(() =>
      salvarCustoFixo(custo?.id ?? null, {
        descricao: descricao.trim(),
        categoria,
        veiculo_id: veiculoId === GERAL ? null : veiculoId,
        periodicidade,
        // no anual o banco refaz valor_mensal a partir do valor_anual
        valor_mensal: periodicidade === 'anual' ? (porMes ?? valorLido!) : valorLido!,
        valor_anual: periodicidade === 'anual' ? valorLido : null,
        inicio: inicioIso,
        fim: fimIso,
      }),
    );
  }

  return (
    <Janela visivel titulo={custo ? 'Editar custo fixo' : 'Novo custo fixo'} aoFechar={() => aoFechar(false)}>
      <Mensagem mensagem={mensagem} aoFechar={() => setMensagem(null)} />
      <LinhaForm minimo={240}>
        <Seletor
          rotulo="Caminhão *"
          opcoes={opcoesVeiculo}
          valor={veiculoId}
          onChange={setVeiculoId}
          ajuda="Geral = da transportadora inteira (contador, escritório). Na tabela por caminhão, é dividido igualmente entre os caminhões ativos."
        />
        <Seletor
          rotulo="Categoria *"
          opcoes={opcoesCategoria}
          valor={categoria}
          onChange={aoEscolherCategoria}
          ajuda={ajudaCategoria}
        />
      </LinhaForm>
      <Campo rotulo="Descrição *" value={descricao} onChangeText={setDescricao} placeholder="Ex.: Seguro Porto — apólice 2026" />
      <LinhaForm minimo={200}>
        <Segmentado rotulo="Cobrança" opcoes={PERIODICIDADE} valor={periodicidade} onChange={setPeriodicidade} />
        <Campo
          rotulo={periodicidade === 'anual' ? 'Valor do ano (R$) *' : 'Valor mensal (R$) *'}
          value={valor}
          onChangeText={(t) => setValor(mascararDecimal(t))}
          keyboardType="numeric"
          inputMode="decimal"
        />
      </LinhaForm>
      {porMes !== null ? <Text style={styles.nota}>Entra {formatarMoeda(porMes)} por mês no resultado (valor do ano ÷ 12).</Text> : null}
      <LinhaForm minimo={200}>
        <CampoData
          rotulo="Vale a partir de *"
          ajuda="O custo entra no resultado a partir do mês desta data."
          valor={inicio}
          onChange={setInicio}
        />
        <CampoData
          rotulo="Vale até"
          ajuda="Deixe vazio se o custo continua. Preencha para encerrar (ex.: última parcela, venda do caminhão)."
          valor={fim}
          onChange={setFim}
        />
      </LinhaForm>
      <View style={styles.botoes}>
        <Botao titulo="Salvar" onPress={aoSalvar} carregando={salvando} />
        <Botao titulo="Cancelar" variante="link" onPress={() => aoFechar(false)} />
      </View>
      {custo ? (
        confirmandoExcluir ? (
          <Botao titulo="Confirmar exclusão" variante="perigo" onPress={() => executar(() => excluirCustoFixo(custo.id))} />
        ) : (
          <Botao titulo="Excluir custo fixo" variante="link" onPress={() => setConfirmandoExcluir(true)} />
        )
      ) : null}
    </Janela>
  );
}

const styles = StyleSheet.create({
  forte: { fontSize: 14, fontWeight: '600', color: Cores.texto },
  suave: { fontSize: 12, color: Cores.textoSuave },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  chipCaminhao: { backgroundColor: '#FEF3C7' },
  chipGeral: { backgroundColor: '#EDE9FE' },
  chipTexto: { fontSize: 12, fontWeight: '700' },
  chipTextoCaminhao: { color: '#92400E' },
  chipTextoGeral: { color: '#5B21B6' },
  caminhoes: { flexDirection: 'row', flexWrap: 'wrap', gap: Espaco.md },
  caminhao: {
    flexGrow: 1,
    flexBasis: 200,
    maxWidth: 320,
    gap: Espaco.sm,
    padding: Espaco.md,
    borderRadius: Raio.md,
    borderWidth: 1,
    borderColor: Cores.borda,
    backgroundColor: Cores.fundo,
  },
  itemGeral: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Espaco.md,
    paddingHorizontal: Espaco.md,
    paddingVertical: Espaco.sm,
    borderWidth: 1,
    borderColor: Cores.borda,
    borderRadius: Raio.md,
    backgroundColor: '#F5F3FF',
  },
  itemSobre: { backgroundColor: Cores.chipClaro },
  itemFora: { backgroundColor: Cores.fundo },
  composicao: { fontSize: 12, fontWeight: '400', color: Cores.textoSuave },
  riscado: { color: Cores.textoSuave },
  texto: { fontSize: 14, color: Cores.texto },
  confirmacao: {
    gap: Espaco.sm,
    padding: Espaco.md,
    borderWidth: 1,
    borderColor: Cores.borda,
    borderRadius: Raio.md,
    backgroundColor: Cores.fundo,
  },
  itemTextos: { flex: 1, gap: 2 },
  caminhaoSobre: { boxShadow: '0 4px 14px rgba(15, 23, 42, 0.10)' },
  caminhaoTopo: { flexDirection: 'row', alignItems: 'center', gap: Espaco.sm },
  caminhaoIcone: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Cores.chipClaro,
  },
  caminhaoNome: { flexShrink: 1 },
  placa: { fontSize: 15, fontWeight: '700', color: Cores.texto },
  caminhaoTotal: { fontSize: 20, fontWeight: '700', color: Cores.texto },
  zerado: { color: Cores.textoSuave },
  barra: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: Cores.borda },
  barraParte: { height: 6 },
  legenda: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: Espaco.sm },
  pontoCaminhao: { color: COR_CAMINHOES },
  pontoGeral: { color: COR_GERAL },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Espaco.md },
  nota: { fontSize: 11, color: Cores.textoSuave },
});
