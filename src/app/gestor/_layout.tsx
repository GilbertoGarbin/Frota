import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState, type ReactNode } from 'react';
import { Slot, usePathname, useRouter, type Href } from 'expo-router';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FaixaAssinatura } from '@/components/gestor/faixa-assinatura';
import { Cores, Espaco, Raio } from '@/constants/tema';
import { useSessao } from '@/context/SessaoContext';

// Menu da spec do gestor (seção 4). Desktop: barra fina escura com os itens principais (ícone e nome
// curto embaixo); Financeiro e Config. abrem uma lista ao lado com as telas do grupo (ícone, nome e
// uma linha explicando). Celular: botão "Menu" no topo abre a lista completa por cima da tela.
type Icone = keyof typeof MaterialCommunityIcons.glyphMap;
type SubItem = {
  rotulo: string;
  descricao: string;
  rota: Href;
  icone: Icone;
  /** só o admin da transportadora vê */
  admin?: boolean;
};
type ItemMenu = {
  /** nome curto, embaixo do ícone na barra fina */
  rotulo: string;
  /** nome completo (título no celular, na gaveta e no topo da lista do grupo) */
  nome: string;
  icone: Icone;
  rota?: Href;
  filhos?: SubItem[];
};
const MENU: ItemMenu[] = [
  { rotulo: 'Início', nome: 'Visão Geral', rota: '/gestor', icone: 'view-dashboard-outline' },
  { rotulo: 'Viagens', nome: 'Viagens', rota: '/gestor/viagens', icone: 'map-outline' },
  { rotulo: 'Veículos', nome: 'Veículos & Pneus', rota: '/gestor/veiculos', icone: 'truck-outline' },
  { rotulo: 'Motoristas', nome: 'Motoristas', rota: '/gestor/motoristas', icone: 'account-group-outline' },
  { rotulo: 'Manutenção', nome: 'Manutenções', rota: '/gestor/manutencoes', icone: 'wrench-outline' },
  {
    rotulo: 'Financeiro',
    nome: 'Financeiro',
    icone: 'currency-usd',
    filhos: [
      { rotulo: 'Resumo', descricao: 'Resultado do mês e por caminhão', rota: '/gestor/financeiro', icone: 'chart-box-outline' },
      { rotulo: 'Receber', descricao: 'Fretes e parcelas a receber', rota: '/gestor/receber', icone: 'arrow-down-circle-outline' },
      { rotulo: 'Pagar', descricao: 'Postos, despesas e contas a pagar', rota: '/gestor/pagar', icone: 'arrow-up-circle-outline' },
      { rotulo: 'Extrato', descricao: 'Entradas e saídas já quitadas', rota: '/gestor/extrato', icone: 'swap-vertical' },
    ],
  },
  {
    rotulo: 'Config.',
    nome: 'Configurações',
    icone: 'cog-outline',
    filhos: [
      { rotulo: 'Clientes', descricao: 'Cadastro e formas de recebimento', rota: '/gestor/clientes', icone: 'domain' },
      { rotulo: 'Custos fixos', descricao: 'Seguro, parcelas e outros custos do mês', rota: '/gestor/custos-fixos', icone: 'archive-outline' },
      { rotulo: 'Usuários', descricao: 'Quem acessa e com qual perfil', rota: '/gestor/usuarios', icone: 'account-key-outline', admin: true },
      { rotulo: 'Transportadora', descricao: 'Canhoto e padrões da empresa', rota: '/gestor/configuracoes', icone: 'tune-variant', admin: true },
    ],
  },
];

/** Menu sem as telas só do admin quando quem entrou é gestor. */
function menuDoPapel(admin: boolean): ItemMenu[] {
  return MENU.map((item) => (item.filhos ? { ...item, filhos: item.filhos.filter((f) => admin || !f.admin) } : item)).filter(
    (item) => !item.filhos || item.filhos.length > 0,
  );
}

/** Item da barra leva à própria tela ou, num grupo, à primeira tela dele. */
const rotaDoItem = (item: ItemMenu): Href => item.rota ?? item.filhos![0].rota;
const itemContem = (item: ItemMenu, caminho: string) => item.rota === caminho || !!item.filhos?.some((f) => f.rota === caminho);

/** Nome da tela aberta (título da barra do celular). */
function nomeDaTela(caminho: string): string {
  for (const item of MENU) {
    if (item.rota === caminho) return item.nome;
    const filho = item.filhos?.find((f) => f.rota === caminho);
    if (filho) return filho.rotulo;
  }
  return '';
}

function useMenu() {
  const { acesso } = useSessao();
  return menuDoPapel(acesso?.papel === 'admin');
}

const LARGURA_DESKTOP = 900;

export default function GestorLayout() {
  const { width } = useWindowDimensions();
  const largo = width >= LARGURA_DESKTOP;
  // Clicar no item do menu da tela aberta recomeça a tela (volta para a lista, fecha o formulário)
  const [reinicio, setReinicio] = useState(0);
  const aoReabrir = () => setReinicio((n) => n + 1);
  return (
    <SafeAreaView style={[styles.raiz, largo && styles.raizLarga]}>
      {largo ? (
        <>
          <BarraFina aoReabrir={aoReabrir} />
          <ListaDoGrupo aoReabrir={aoReabrir} />
        </>
      ) : (
        <MenuCelular aoReabrir={aoReabrir} />
      )}
      <View style={styles.conteudo}>
        <FaixaAssinatura />
        <Slot key={reinicio} />
      </View>
    </SafeAreaView>
  );
}

/** Abre a tela; se ela já está aberta, recomeça (fecha formulário, volta à lista). */
function useAbrir(aoReabrir: () => void) {
  const router = useRouter();
  const caminho = usePathname();
  return (rota: Href) => {
    if (rota === caminho) aoReabrir();
    router.navigate(rota);
  };
}

// ---------- desktop ----------

function BarraFina({ aoReabrir }: { aoReabrir: () => void }) {
  const caminho = usePathname();
  const abrir = useAbrir(aoReabrir);
  const { acesso, sair } = useSessao();
  const menu = useMenu();

  return (
    <View style={styles.barraFina}>
      <View style={styles.marcaFina} accessibilityLabel={acesso?.tenantNome ?? 'Frota'}>
        <MaterialCommunityIcons name="truck-fast-outline" size={26} color={Cores.branco} />
      </View>
      <ScrollView role="navigation" style={styles.lista} contentContainerStyle={styles.listaFina}>
        {menu.map((item) => {
          const ativo = itemContem(item, caminho);
          return (
            <Pressable
              key={item.nome}
              accessibilityRole="link"
              accessibilityLabel={item.nome}
              accessibilityState={{ selected: ativo }}
              onPress={() => abrir(rotaDoItem(item))}
              style={({ hovered }) => [styles.botaoFino, hovered && !ativo && styles.botaoFinoHover, ativo && styles.botaoFinoAtivo]}>
              <MaterialCommunityIcons name={item.icone} size={22} color={ativo ? Cores.branco : TEXTO_MENU} />
              <Text style={[styles.botaoFinoTexto, ativo && styles.botaoFinoTextoAtivo]} numberOfLines={1}>
                {item.rotulo}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={styles.rodapeFino}>
        <View
          style={styles.avatar}
          accessibilityLabel={`${acesso?.nome ?? ''} · ${acesso?.papel === 'admin' ? 'Admin' : 'Gestor'}`}>
          <Text style={styles.avatarTexto}>{iniciais(acesso?.nome)}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sair"
          onPress={sair}
          style={({ hovered }) => [styles.botaoFino, hovered && styles.botaoFinoHover]}>
          <MaterialCommunityIcons name="logout" size={20} color={TEXTO_MENU} />
          <Text style={styles.botaoFinoTexto}>Sair</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Lista ao lado da barra fina, só quando a tela aberta é de um grupo (Financeiro, Config.). */
function ListaDoGrupo({ aoReabrir }: { aoReabrir: () => void }) {
  const caminho = usePathname();
  const abrir = useAbrir(aoReabrir);
  const grupo = useMenu().find((item) => item.filhos?.some((f) => f.rota === caminho));
  if (!grupo?.filhos) return null;

  return (
    <View style={styles.grupo}>
      <Text style={styles.grupoTitulo}>{grupo.nome}</Text>
      <ScrollView style={styles.lista}>
        {grupo.filhos.map((f) => {
          const ativo = f.rota === caminho;
          return (
            <Pressable
              key={f.rotulo}
              accessibilityRole="link"
              accessibilityState={{ selected: ativo }}
              onPress={() => abrir(f.rota)}
              style={({ hovered }) => [styles.grupoItem, hovered && !ativo && styles.grupoItemHover, ativo && styles.grupoItemAtivo]}>
              <MaterialCommunityIcons name={f.icone} size={22} color={ativo ? Cores.primaria : Cores.textoSuave} />
              <View style={styles.grupoTextos}>
                <Text style={[styles.grupoNome, ativo && styles.grupoNomeAtivo]} numberOfLines={1}>
                  {f.rotulo}
                </Text>
                <Text style={styles.grupoDescricao} numberOfLines={1}>
                  {f.descricao}
                </Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color={Cores.textoSuave} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function iniciais(nome?: string | null): string {
  const partes = (nome ?? '').trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '?';
  const primeira = partes[0][0];
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : '';
  return (primeira + ultima).toUpperCase();
}

// ---------- celular ----------

// Tela estreita: barra no topo com o botão ☰ e o nome da tela; o botão abre a lista completa por cima.
function MenuCelular({ aoReabrir }: { aoReabrir: () => void }) {
  const caminho = usePathname();
  const [aberto, setAberto] = useState(false);

  return (
    <View style={styles.barra}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Abrir o menu"
        onPress={() => setAberto(true)}
        hitSlop={8}
        style={({ pressed }) => [styles.botaoMenu, pressed && styles.botaoMenuApertado]}>
        <MaterialCommunityIcons name="menu" size={26} color={Cores.branco} />
        <Text style={styles.botaoMenuTexto}>Menu</Text>
      </Pressable>
      <Text style={styles.barraTitulo} numberOfLines={1}>
        {nomeDaTela(caminho)}
      </Text>
      <Modal visible={aberto} transparent animationType="fade" onRequestClose={() => setAberto(false)}>
        <View style={styles.gaveta}>
          <SafeAreaView style={styles.gavetaPainel}>
            <Gaveta
              aoReabrir={aoReabrir}
              aoEscolher={() => setAberto(false)}
              fechar={
                <Pressable accessibilityRole="button" accessibilityLabel="Fechar o menu" onPress={() => setAberto(false)} hitSlop={10}>
                  <MaterialCommunityIcons name="close" size={24} color={TEXTO_MENU} />
                </Pressable>
              }
            />
          </SafeAreaView>
          {/* tocar fora do menu fecha */}
          <Pressable accessibilityLabel="Fechar o menu" style={styles.gavetaFundo} onPress={() => setAberto(false)} />
        </View>
      </Modal>
    </View>
  );
}

type PropsGaveta = {
  aoReabrir: () => void;
  /** fecha a gaveta ao escolher um item */
  aoEscolher: () => void;
  /** botão de fechar ao lado do nome */
  fechar: ReactNode;
};

function Gaveta({ aoReabrir, aoEscolher, fechar }: PropsGaveta) {
  const caminho = usePathname();
  const abrir = useAbrir(aoReabrir);
  const { acesso, sair } = useSessao();
  const menu = useMenu();

  const linha = (chave: string, rotulo: string, icone: Icone, rota: Href, sub?: boolean) => {
    const ativo = rota === caminho;
    return (
      <Pressable
        key={chave}
        accessibilityRole="link"
        accessibilityState={{ selected: ativo }}
        onPress={() => {
          aoEscolher();
          abrir(rota);
        }}
        style={[styles.item, sub && styles.itemSub, ativo && styles.itemAtivo]}>
        <MaterialCommunityIcons name={icone} size={sub ? 16 : 18} color={ativo ? Cores.branco : TEXTO_MENU} />
        <Text style={[styles.itemTexto, sub && styles.itemTextoSub, ativo && styles.itemTextoAtivo]}>{rotulo}</Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.lateral}>
      <View style={styles.marca}>
        <View style={styles.marcaTextos}>
          <Text style={styles.marcaNome} numberOfLines={1}>
            {acesso?.tenantNome ?? 'Frota'}
          </Text>
          <Text style={styles.marcaSub}>Gestão de frota</Text>
        </View>
        {fechar}
      </View>
      <ScrollView role="navigation" style={styles.lista} contentContainerStyle={styles.listaItens}>
        {menu.map((item) =>
          item.filhos ? (
            <View key={item.nome} style={styles.grupoGaveta}>
              <View style={styles.grupoGavetaTitulo}>
                <MaterialCommunityIcons name={item.icone} size={18} color={TEXTO_MENU_SUAVE} />
                <Text style={styles.grupoGavetaTexto}>{item.nome}</Text>
              </View>
              {item.filhos.map((f) => linha(f.rotulo, f.rotulo, f.icone, f.rota, true))}
            </View>
          ) : (
            linha(item.nome, item.nome, item.icone, rotaDoItem(item))
          ),
        )}
      </ScrollView>
      <View style={styles.rodape}>
        <Text style={styles.usuario} numberOfLines={1}>
          {acesso?.nome ?? ''}
          {acesso ? ` · ${acesso.papel === 'admin' ? 'Admin' : 'Gestor'}` : ''}
        </Text>
        <Pressable accessibilityRole="button" onPress={sair} style={styles.item}>
          <MaterialCommunityIcons name="logout" size={18} color={TEXTO_MENU} />
          <Text style={styles.itemTexto}>Sair</Text>
        </Pressable>
      </View>
    </View>
  );
}

const TEXTO_MENU = '#CBD5E1';
const TEXTO_MENU_SUAVE = '#94A3B8';

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: Cores.texto },
  raizLarga: { flexDirection: 'row' },
  conteudo: { flex: 1, backgroundColor: Cores.fundo },
  lista: { flex: 1 },

  // desktop: barra fina escura
  barraFina: { width: 84, backgroundColor: Cores.texto, paddingVertical: Espaco.md },
  marcaFina: {
    alignItems: 'center',
    paddingBottom: Espaco.md,
    marginBottom: Espaco.sm,
    marginHorizontal: Espaco.md,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  listaFina: { gap: 2, paddingBottom: Espaco.md },
  botaoFino: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 60,
    paddingHorizontal: 2,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  botaoFinoHover: { backgroundColor: 'rgba(255,255,255,0.06)' },
  botaoFinoAtivo: { backgroundColor: 'rgba(255,255,255,0.1)', borderLeftColor: Cores.primaria },
  botaoFinoTexto: { fontSize: 11, color: TEXTO_MENU, textAlign: 'center' },
  botaoFinoTextoAtivo: { color: Cores.branco, fontWeight: '700' },
  rodapeFino: {
    alignItems: 'stretch',
    gap: Espaco.xs,
    paddingTop: Espaco.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  avatar: {
    alignSelf: 'center',
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  avatarTexto: { fontSize: 13, fontWeight: '700', color: Cores.branco },

  // desktop: lista do grupo (Financeiro, Config.)
  grupo: {
    width: 260,
    backgroundColor: Cores.branco,
    borderRightWidth: 1,
    borderRightColor: Cores.borda,
    paddingTop: Espaco.xl,
  },
  grupoTitulo: { fontSize: 20, fontWeight: '700', color: Cores.texto, paddingHorizontal: Espaco.lg, marginBottom: Espaco.md },
  grupoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Espaco.md,
    minHeight: 60,
    paddingLeft: Espaco.lg - 3,
    paddingRight: Espaco.md,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  grupoItemHover: { backgroundColor: Cores.fundo },
  grupoItemAtivo: { backgroundColor: Cores.chipClaro, borderLeftColor: Cores.primaria },
  grupoTextos: { flex: 1, minWidth: 0 },
  grupoNome: { fontSize: 15, fontWeight: '600', color: Cores.texto },
  grupoNomeAtivo: { color: Cores.primariaEscura },
  grupoDescricao: { fontSize: 12, color: Cores.textoSuave, marginTop: 2 },

  // celular: barra do topo e gaveta
  barra: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Espaco.md,
    minHeight: 56,
    paddingHorizontal: Espaco.md,
    backgroundColor: Cores.texto,
  },
  botaoMenu: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Espaco.xs,
    minHeight: 44,
    paddingHorizontal: Espaco.md,
    borderRadius: Raio.sm,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  botaoMenuApertado: { backgroundColor: 'rgba(255,255,255,0.18)' },
  botaoMenuTexto: { fontSize: 15, fontWeight: '600', color: Cores.branco },
  barraTitulo: { flex: 1, fontSize: 16, fontWeight: '600', color: TEXTO_MENU },
  gaveta: { flex: 1, flexDirection: 'row' },
  gavetaPainel: { width: 280, maxWidth: '85%', backgroundColor: Cores.texto },
  gavetaFundo: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.5)' },

  lateral: { flex: 1, backgroundColor: Cores.texto, paddingVertical: Espaco.xl },
  marca: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Espaco.md,
    paddingHorizontal: Espaco.xl,
    paddingBottom: Espaco.xl,
    marginBottom: Espaco.md,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  marcaTextos: { flex: 1 },
  marcaNome: { fontSize: 15, fontWeight: '600', color: Cores.branco },
  marcaSub: { fontSize: 12, color: TEXTO_MENU_SUAVE, marginTop: 2 },
  listaItens: { gap: 2, paddingHorizontal: Espaco.md, paddingBottom: Espaco.md },
  rodape: {
    gap: Espaco.xs,
    paddingHorizontal: Espaco.md,
    paddingTop: Espaco.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  usuario: { fontSize: 13, color: TEXTO_MENU_SUAVE, paddingHorizontal: Espaco.md },
  grupoGaveta: { gap: 2, marginTop: Espaco.sm },
  grupoGavetaTitulo: { flexDirection: 'row', alignItems: 'center', gap: Espaco.sm, minHeight: 32, paddingHorizontal: Espaco.md },
  grupoGavetaTexto: { fontSize: 12, fontWeight: '700', color: TEXTO_MENU_SUAVE, textTransform: 'uppercase', letterSpacing: 0.5 },

  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Espaco.sm,
    minHeight: 40,
    paddingHorizontal: Espaco.md,
    borderRadius: Raio.sm,
  },
  itemAtivo: { backgroundColor: Cores.primaria },
  itemSub: { minHeight: 36, marginLeft: Espaco.lg },
  itemTexto: { fontSize: 14, color: TEXTO_MENU },
  itemTextoSub: { fontSize: 13 },
  itemTextoAtivo: { color: Cores.branco, fontWeight: '600' },
});
