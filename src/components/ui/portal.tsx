import type { PropsWithChildren } from 'react';

/** No celular o conteúdo fica no lugar (a versão web, portal.web.tsx, desenha por cima da página). */
export function Portal({ children }: PropsWithChildren) {
  return <>{children}</>;
}
