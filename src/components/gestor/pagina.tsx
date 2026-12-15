import type { PropsWithChildren, ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Cores, Espaco } from '@/constants/tema';

type Props = PropsWithChildren<{
  titulo: string;
  subtitulo?: string;
  /** botão de ação principal, à direita do título */
  acao?: ReactNode;
  /** formulários ficam numa coluna estreita; listas usam a largura toda */
  estreita?: boolean;
  /** formulário grande com campos lado a lado (LinhaForm) */
  media?: boolean;
  /** tabela que aproveita a tela inteira (ex.: Viagens), sem o limite de 1200 px */
  larga?: boolean;
  /** subtítulo na mesma linha do título (quebra para baixo se não couber) */
  subtituloAoLado?: boolean;
  /** faixa acima do título (ex.: `AbasConfig` nas telas de Configurações) */
  topo?: ReactNode;
}>;

/** Área de conteúdo de uma tela do painel do gestor (ao lado do menu). */
export function Pagina({ titulo, subtitulo, acao, estreita, media, larga, subtituloAoLado, topo, children }: Props) {
  return (
    <ScrollView contentContainerStyle={styles.rolagem} keyboardShouldPersistTaps="handled">
      {/* a faixa do topo usa a largura toda, mesmo quando o conteúdo é estreito */}
      {topo ? <View style={[styles.conteudo, styles.topo]}>{topo}</View> : null}
      <View style={[styles.conteudo, estreita && styles.estreita, media && styles.media, larga && styles.larga]}>
        <View style={styles.cabecalho}>
          <View style={[styles.titulos, subtituloAoLado && styles.titulosLado]}>
            <Text accessibilityRole="header" style={styles.titulo}>
              {titulo}
            </Text>
            {subtitulo ? <Text style={styles.subtitulo}>{subtitulo}</Text> : null}
          </View>
          {acao}
        </View>
        {children}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  rolagem: { flexGrow: 1, padding: Espaco.xl },
  conteudo: { width: '100%', maxWidth: 1200, gap: Espaco.lg },
  topo: { marginBottom: Espaco.lg },
  estreita: { maxWidth: 560 },
  media: { maxWidth: 920 },
  larga: { maxWidth: '100%' },
  cabecalho: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Espaco.md },
  titulos: { flex: 1, minWidth: 200, gap: 2 },
  titulosLado: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: Espaco.md },
  titulo: { fontSize: 24, fontWeight: '700', color: Cores.texto },
  subtitulo: { fontSize: 12, color: Cores.textoSuave },
});
