import type { PropsWithChildren } from 'react';
import { createPortal } from 'react-dom';

/**
 * Desenha o conteúdo direto no fim da página (web), por cima de tudo. No navegador cada View
 * do react-native-web é uma camada própria (z-index 0), então uma lista suspensa dentro do
 * formulário ficaria por trás dos campos de baixo.
 */
export function Portal({ children }: PropsWithChildren) {
  return createPortal(children, document.body);
}
