import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Cores } from '@/constants/tema';

type Props = {
  icone: keyof typeof MaterialCommunityIcons.glyphMap;
  /** o que o botão faz (leitor de tela) — ex.: "Lançar abastecimento" */
  rotulo: string;
  onPress: () => void;
};

/**
 * Botão redondo só com ícone, para ações do cabeçalho dos blocos (ex.: "+" para lançar). Na web,
 * passar o mouse mostra o rótulo num balão acima do botão (alinhado pela direita).
 */
export function BotaoIcone({ icone, rotulo, onPress }: Props) {
  const [dica, setDica] = useState(false);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={rotulo}
        onPress={onPress}
        onHoverIn={() => setDica(true)}
        onHoverOut={() => setDica(false)}
        hitSlop={6}
        style={({ pressed }) => [styles.botao, pressed && styles.pressionado]}>
        <MaterialCommunityIcons name={icone} size={20} color={Cores.primaria} />
      </Pressable>
      {dica && Platform.OS === 'web' ? (
        <View style={styles.balao} pointerEvents="none">
          <Text style={styles.balaoTexto} numberOfLines={1}>
            {rotulo}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  botao: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Cores.primaria,
    backgroundColor: Cores.branco,
  },
  pressionado: { backgroundColor: Cores.chipClaro },
  balao: {
    position: 'absolute',
    bottom: '100%',
    right: 0,
    marginBottom: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: Cores.texto,
  },
  balaoTexto: { fontSize: 12, color: Cores.branco, whiteSpace: 'nowrap' } as object,
});
