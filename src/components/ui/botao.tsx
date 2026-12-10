import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { Cores, Espaco, Raio } from '@/constants/tema';

type Props = {
  titulo: string;
  onPress: () => void;
  /** azul/vermelho: contorno com fundo clarinho da mesma cor (ex.: Editar / Excluir) */
  variante?: 'primario' | 'contorno' | 'link' | 'perigo' | 'azul' | 'vermelho';
  /** menor, para ações dentro de tabelas e cabeçalhos */
  compacto?: boolean;
  /** ainda menor, para caber na altura de uma linha de tabela */
  mini?: boolean;
  carregando?: boolean;
  desativado?: boolean;
};

export function Botao({ titulo, onPress, variante = 'primario', compacto, mini, carregando, desativado }: Props) {
  const inativo = desativado || carregando;
  const corTexto =
    variante === 'primario' || variante === 'perigo' ? Cores.branco : variante === 'vermelho' ? Cores.perigo : Cores.primaria;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inativo, busy: carregando }}
      disabled={inativo}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        compacto && styles.compacto,
        styles[variante],
        mini && styles.mini,
        inativo && styles.inativo,
        pressed && styles.pressionado,
      ]}>
      {carregando ? (
        <ActivityIndicator size="small" color={corTexto} />
      ) : (
        <Text style={[styles.texto, compacto && styles.textoCompacto, mini && styles.textoMini, { color: corTexto }]}>{titulo}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Espaco.lg,
    borderRadius: Raio.sm,
  },
  compacto: { minHeight: 36, paddingHorizontal: Espaco.md },
  primario: { backgroundColor: Cores.primaria },
  perigo: { backgroundColor: Cores.perigo },
  contorno: { borderWidth: 1, borderColor: Cores.primaria, backgroundColor: Cores.branco },
  azul: { borderWidth: 1, borderColor: Cores.primaria, backgroundColor: Cores.chipClaro },
  vermelho: { borderWidth: 1, borderColor: Cores.perigo, backgroundColor: Cores.perigoFundo },
  link: { minHeight: 40 },
  mini: { minHeight: 28, paddingHorizontal: Espaco.sm },
  inativo: { opacity: 0.5 },
  pressionado: { opacity: 0.8 },
  texto: { fontSize: 16, fontWeight: '600' },
  textoCompacto: { fontSize: 14 },
  textoMini: { fontSize: 13 },
});
