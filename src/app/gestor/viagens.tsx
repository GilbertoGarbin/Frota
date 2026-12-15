import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { DetalheViagem, margemPercentual, tomDaMargem } from '@/components/gestor/detalhe-viagem';
import { FormViagem } from '@/components/gestor/form-viagem';
import { Pagina } from '@/components/gestor/pagina';
import { Aviso } from '@/components/ui/aviso';
import { Botao } from '@/components/ui/botao';
import { CampoBusca } from '@/components/ui/campo-busca';
import { Seletor } from '@/components/ui/seletor';
import { Selo } from '@/components/ui/selo';
import { Tabela } from '@/components/ui/tabela';
import { Cores, Espaco, Raio } from '@/constants/tema';
import { useCarregar } from '@/hooks/use-carregar';
import {
  carregarTelaViagens,
  ROTULO_STATUS,
  type StatusViagem,
  type Viagem,
} from '@/services/viagens.service';
import { formatarData, formatarMoeda, formatarPercentual } from '@/utils/formato';

type Filtro = 'todas' | StatusViagem | 'adiantamento';

const FILTROS: { valor: Filtro; rotulo: string }[] = [
  { valor: 'todas', rotulo: 'Todas' },
  { valor: 'programada', rotulo: 'Programadas' },
  { valor: 'em_andamento', rotulo: 'Em andamento' },
  { valor: 'finalizada', rotulo: 'Finalizadas' },
  { valor: 'adiantamento', rotulo: 'Adiantamento em aberto' },
];

const adiantamentoEmAberto = (v: Viagem) =>
  v.status === 'finalizada' && v.valor_adiantamento > 0 && !v.adiantamento_acertado;

type Modo = { tipo: 'lista' } | { tipo: 'nova' } | { tipo: 'editar'; viagem: Viagem } | { tipo: 'detalhe'; id: string };

// Tela 4 — Gestão de Viagens e DRE por rota
export default function Viagens() {
  const parametros = useLocalSearchParams<{ filtro?: string; viagem?: string }>();
  const { dados, erro, recarregar } = useCarregar(carregarTelaViagens);
  const [modo, setModo] = useState<Modo>(parametros.viagem ? { tipo: 'detalhe', id: parametros.viagem } : { tipo: 'lista' });
  const [filtro, setFiltro] = useState<Filtro>(parametros.filtro === 'adiantamento' ? 'adiantamento' : 'todas');
  const [busca, setBusca] = useState('');

  const nomeMotorista = (id: string) => dados?.motoristas.find((m) => m.id === id)?.nome ?? '—';
  const placa = (id: string) => dados?.veiculos.find((v) => v.id === id)?.placa ?? '—';

  const formulario =
    dados && (modo.tipo === 'nova' || modo.tipo === 'editar') ? (
      <FormViagem
        viagem={modo.tipo === 'editar' ? modo.viagem : null}
        motoristas={dados.motoristas}
        veiculos={dados.veiculos}
        clientes={dados.clientes}
        formas={dados.formas}
        aoFechar={(salvou) => {
          if (salvou) recarregar();
          setModo(modo.tipo === 'editar' ? { tipo: 'detalhe', id: modo.viagem.id } : { tipo: 'lista' });
        }}
      />
    ) : null;

  // cadastrar e editar abrem numa página inteira, no lugar da lista ou do detalhe
  if (formulario) return formulario;

  const detalheId = modo.tipo === 'detalhe' ? modo.id : modo.tipo === 'editar' ? modo.viagem.id : null;
  if (dados && detalheId) {
    const viagem = dados.viagens.find((v) => v.id === detalheId);
    return (
      <>
        <DetalheViagem
          key={`${detalheId}-${viagem?.atualizado_em}`}
          viagemId={detalheId}
          nomeMotorista={viagem ? nomeMotorista(viagem.motorista_id) : '—'}
          placa={viagem ? placa(viagem.veiculo_id) : '—'}
          aoVoltar={() => {
            recarregar();
            setModo({ tipo: 'lista' });
          }}
          aoEditar={(v) => setModo({ tipo: 'editar', viagem: v })}
        />
      </>
    );
  }

  const termo = busca.trim().toLowerCase();
  const visiveis = (dados?.viagens ?? []).filter((v) => {
    if (filtro === 'adiantamento' ? !adiantamentoEmAberto(v) : filtro !== 'todas' && v.status !== filtro) return false;
    if (!termo) return true;
    return [v.origem, v.destino, v.cliente ?? '', nomeMotorista(v.motorista_id), placa(v.veiculo_id)]
      .join(' ')
      .toLowerCase()
      .includes(termo);
  });

  return (
    <Pagina
      titulo="Viagens"
      larga
      subtitulo="Crie, atribua e acompanhe a margem de cada viagem."
      acao={
        <View style={styles.acoes}>
          <CampoBusca valor={busca} onChange={setBusca} placeholder="Placa, motorista, cliente ou cidade" />
          <Seletor rotulo="Mostrar" opcoes={FILTROS} valor={filtro} onChange={setFiltro} compacto />
          <Botao titulo="+ Nova viagem" compacto onPress={() => setModo({ tipo: 'nova' })} desativado={!dados} />
        </View>
      }>
      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}

      {!dados ? (
        erro ? null : <ActivityIndicator color={Cores.primaria} />
      ) : visiveis.length === 0 ? (
        <View style={styles.vazio}>
          <Text style={styles.suave}>
            {dados.viagens.length === 0 ? 'Nenhuma viagem cadastrada ainda.' : 'Nenhuma viagem neste filtro.'}
          </Text>
        </View>
      ) : (
        <ListaViagens
          viagens={visiveis}
          motorista={nomeMotorista}
          placa={placa}
          aoAbrir={(v) => setModo({ tipo: 'detalhe', id: v.id })}
        />
      )}
    </Pagina>
  );
}

type PropsLista = {
  viagens: Viagem[];
  motorista: (id: string) => string;
  placa: (id: string) => string;
  aoAbrir: (v: Viagem) => void;
};

const ICONE_STATUS: Record<StatusViagem, keyof typeof MaterialCommunityIcons.glyphMap> = {
  programada: 'clock-outline',
  em_andamento: 'truck-outline',
  finalizada: 'check',
};
const COR_STATUS = { sucesso: Cores.sucessoTexto, aviso: Cores.avisoTexto, neutro: Cores.textoSuave } as const;

/** Margem: só na viagem finalizada; verde/vermelha pela mesma régua do detalhe. */
function textoMargem(v: Viagem) {
  const margem = margemPercentual(v);
  if (v.status !== 'finalizada' || v.resultado_operacional === null) return { texto: '—', tom: 'neutro' as const };
  return { texto: `${formatarMoeda(v.resultado_operacional)} (${formatarPercentual(margem)})`, tom: tomDaMargem(margem) };
}

function Margem({ viagem }: { viagem: Viagem }) {
  const { texto, tom } = textoMargem(viagem);
  return <Text style={[styles.valor, styles.margem, tom !== 'neutro' && { color: COR_TOM[tom] }]}>{texto}</Text>;
}
const COR_TOM = { sucesso: Cores.sucessoTexto, perigo: Cores.perigoTexto } as const;

function Situacao({ viagem: v }: { viagem: Viagem }) {
  const status = v.status as StatusViagem;
  const cor = status === 'finalizada' ? 'sucesso' : status === 'em_andamento' ? 'aviso' : 'neutro';
  return (
    <View style={styles.situacao}>
      <View style={[styles.status, styles[`status_${cor}`]]}>
        <MaterialCommunityIcons name={ICONE_STATUS[status]} size={14} color={COR_STATUS[cor]} />
        <Text style={[styles.statusTexto, { color: COR_STATUS[cor] }]}>{ROTULO_STATUS[status]}</Text>
      </View>
      {adiantamentoEmAberto(v) ? <Selo tipo="aviso">Adiantamento em aberto</Selo> : null}
    </View>
  );
}

/**
 * Uma linha por viagem (planilha) para comparar frete e margem de uma olhada; combustível, comissão
 * e despesas ficam no detalhe. Em tela estreita, cada viagem vira um cartão pequeno.
 */
function ListaViagens({ viagens, motorista, placa, aoAbrir }: PropsLista) {
  const { width } = useWindowDimensions();
  if (width < 900) {
    return (
      <View style={styles.lista}>
        {viagens.map((v) => (
          <Pressable
            key={v.id}
            accessibilityRole="button"
            accessibilityLabel={`Abrir viagem ${v.origem} para ${v.destino}`}
            onPress={() => aoAbrir(v)}
            style={({ pressed, hovered }) => [styles.cartao, (pressed || hovered) && styles.cartaoSobre]}>
            <View style={styles.cartaoTopo}>
              <Text style={styles.rota} numberOfLines={2}>
                {v.origem} → {v.destino}
              </Text>
              <Situacao viagem={v} />
            </View>
            <Text style={styles.suave} numberOfLines={1}>
              {formatarData(v.data_prevista)} · {motorista(v.motorista_id)} · {placa(v.veiculo_id)}
              {v.cliente ? ` · ${v.cliente}` : ''}
            </Text>
            <View style={styles.cartaoNumeros}>
              <Text style={styles.suave}>
                Frete <Text style={styles.valor}>{formatarMoeda(v.valor_frete_total)}</Text>
              </Text>
              <Text style={styles.suave}>
                Margem <Margem viagem={v} />
              </Text>
            </View>
          </Pressable>
        ))}
      </View>
    );
  }
  return (
    <Tabela
      itens={viagens}
      chave={(v) => v.id}
      vazio="Nenhuma viagem."
      aoTocar={aoAbrir}
      dicaToque="Abre a viagem"
      colunas={[
        {
          titulo: 'Rota',
          flex: 2,
          celula: (v) => (
            <Text style={styles.rotaTabela}>
              {v.origem} → {v.destino}
            </Text>
          ),
        },
        { titulo: 'Saída', largura: 110, celula: (v) => formatarData(v.data_prevista) },
        { titulo: 'Motorista · Caminhão', flex: 1.4, celula: (v) => `${motorista(v.motorista_id)} · ${placa(v.veiculo_id)}` },
        { titulo: 'Cliente', flex: 1.2, celula: (v) => v.cliente || '—' },
        {
          titulo: 'Frete',
          largura: 130,
          direita: true,
          celula: (v) => <Text style={styles.valor}>{formatarMoeda(v.valor_frete_total)}</Text>,
        },
        { titulo: 'Margem', largura: 190, direita: true, celula: (v) => <Margem viagem={v} /> },
        { titulo: 'Situação', largura: 170, celula: (v) => <Situacao viagem={v} /> },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  acoes: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: Espaco.sm,
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  suave: { fontSize: 13, color: Cores.textoSuave },
  rotaTabela: { fontSize: 14, fontWeight: '600', color: Cores.texto },
  valor: { fontSize: 14, fontWeight: '500', color: Cores.texto },
  margem: { fontWeight: '600' },
  situacao: { alignItems: 'flex-start', gap: 4 },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Espaco.sm,
    paddingVertical: 3,
    borderRadius: 999,
  },
  status_sucesso: { backgroundColor: Cores.sucessoFundo },
  status_aviso: { backgroundColor: Cores.avisoFundo },
  status_neutro: { backgroundColor: Cores.fundo },
  statusTexto: { fontSize: 12, fontWeight: '600' },
  lista: { gap: Espaco.sm },
  vazio: {
    padding: Espaco.xxl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Cores.borda,
    borderRadius: Raio.md,
    backgroundColor: Cores.branco,
  },
  cartao: {
    gap: 4,
    paddingHorizontal: Espaco.md,
    paddingVertical: Espaco.sm,
    borderWidth: 1,
    borderColor: Cores.borda,
    borderRadius: Raio.md,
    backgroundColor: Cores.branco,
  },
  // mouse em cima: mesmo azul das linhas das tabelas
  cartaoSobre: { backgroundColor: Cores.destaque, borderColor: '#93C5FD' },
  cartaoTopo: { flexDirection: 'row', alignItems: 'flex-start', gap: Espaco.sm },
  rota: { flex: 1, fontSize: 15, fontWeight: '700', color: Cores.texto },
  cartaoNumeros: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Espaco.lg },
});
