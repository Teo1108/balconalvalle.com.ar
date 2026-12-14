'use client';

// Formulario de una acción que pide confirmación antes de enviarse.
// Con soloFechaFutura: solo pregunta si el campo "fecha" es posterior a hoy.
import type { ReactNode } from 'react';

export default function FormConfirmar({
  accion,
  mensaje,
  hoy,
  soloFechaFutura = false,
  className,
  children,
}: {
  accion: (form: FormData) => void | Promise<void>;
  mensaje: string;
  hoy?: string;
  soloFechaFutura?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <form
      action={accion}
      className={className}
      onSubmit={(e) => {
        if (soloFechaFutura) {
          const fecha = String(new FormData(e.currentTarget).get('fecha') ?? '');
          if (!hoy || fecha <= hoy) return;
        }
        if (!window.confirm(mensaje)) e.preventDefault();
      }}
    >
      {children}
    </form>
  );
}
