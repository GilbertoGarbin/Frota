// O projeto não instala @types/react-dom; só o portal da web (portal.web.tsx) usa o react-dom.
declare module 'react-dom' {
  import type { ReactNode, ReactPortal } from 'react';
  export function createPortal(children: ReactNode, container: Element | DocumentFragment): ReactPortal;
}
