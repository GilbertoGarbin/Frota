import type MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { Href } from 'expo-router';

// Cards da tela Configurações do gestor (src/app/gestor/configuracoes.tsx). Configuração nova da
// transportadora = card novo aqui + tela em src/app/gestor/ com `voltar={VOLTAR_CONFIG}`.
export type CardConfig = {
  titulo: string;
  descricao: string;
  rota: Href;
  icone: keyof typeof MaterialCommunityIcons.glyphMap;
  /** só o admin da transportadora vê */
  admin?: boolean;
};

export const CARDS_CONFIG: CardConfig[] = [
  {
    titulo: 'Clientes',
    descricao: 'Cadastro dos clientes e das formas de recebimento do frete (prazos e parcelas).',
    rota: '/gestor/clientes',
    icone: 'domain',
  },
  {
    titulo: 'Custos fixos',
    descricao: 'Seguro, parcelas, salários e outros custos do mês, por caminhão ou gerais.',
    rota: '/gestor/custos-fixos',
    icone: 'archive-outline',
  },
  {
    titulo: 'Usuários',
    descricao: 'Quem acessa o sistema e com qual perfil. Cria gestores e acessos de motorista.',
    rota: '/gestor/usuarios',
    icone: 'account-key-outline',
    admin: true,
  },
  {
    titulo: 'Transportadora',
    descricao: 'Padrões da empresa, como exigir o canhoto para finalizar a viagem.',
    rota: '/gestor/transportadora',
    icone: 'tune-variant',
    admin: true,
  },
];

/** Telas que ficam dentro de Configurações (deixam o botão "Config." do menu marcado). */
export const ROTAS_CONFIG: Href[] = ['/gestor/configuracoes', ...CARDS_CONFIG.map((c) => c.rota)];

/** Link "← Configurações" no topo de cada tela aberta por um card. */
export const VOLTAR_CONFIG = { rotulo: 'Configurações', rota: '/gestor/configuracoes' as Href };
