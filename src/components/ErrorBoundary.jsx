import React from 'react';

/**
 * Red de seguridad global: si un componente lanza un error al renderizar, React desmonta TODO el árbol y deja
 * la pantalla en blanco. Este límite muestra una pantalla oscura con salida (reintentar / recargar) en su lugar.
 * Es un componente de clase porque React aún no ofrece límites de error con hooks.
 */
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Solo consola: nada del estado financiero se envía a ningún sitio.
    console.error('[Wallet Flow] Error de interfaz:', error, info?.componentStack);
    // La precarga no puede tapar el aviso de error.
    window.__wfHidePreloader?.();
  }

  render() {
    if (!this.state.error) return this.props.children;
    const { fullScreen = true, label = 'Algo salió mal' } = this.props;
    return (
      <div
        role="alert"
        className={`flex flex-col items-center justify-center gap-5 px-6 text-center bg-[#09080E] ${
          fullScreen ? 'min-h-[100dvh]' : 'liquid-glass py-10'
        }`}
      >
        <div className="max-w-xs">
          <h1 className="text-lg font-black text-white">{label}</h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            Tus datos están a salvo. Vuelve a intentarlo; si sigue pasando, recarga la aplicación.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="min-h-[48px] px-5 rounded-2xl text-sm font-bold text-white border border-white/15 bg-white/[0.06] cursor-pointer"
          >
            Reintentar
          </button>
          <button
            type="button"
            onClick={() => {
              // Si la causa fue una caché local dañada, recargar no bastaría: se borra solo la caché (la sesión y los datos del servidor siguen).
              try {
                for (const key of Object.keys(localStorage)) {
                  if (key.startsWith('wf_saved_state_')) localStorage.removeItem(key);
                }
              } catch {
                /* almacenamiento no disponible */
              }
              window.location.reload();
            }}
            className="liquid-button-primary min-h-[48px] px-5 text-sm font-bold cursor-pointer"
          >
            Recargar
          </button>
        </div>
      </div>
    );
  }
}
