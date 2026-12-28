const PLAN_PLUS_STORAGE_KEY = 'suaempresa:plan-plus-v3';

/** O Plano Plus inicia desativado e pode ser alterado pelo comando de desenvolvimento no console. */
export const PLAN_PLUS_ENABLED =
  import.meta.env.DEV && localStorage.getItem(PLAN_PLUS_STORAGE_KEY) === 'ativado';

declare global {
  interface Window {
    __planoPlus?: (acao: 'ativar' | 'desativar') => void;
  }
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  window.__planoPlus = (acao) => {
    if (acao !== 'ativar' && acao !== 'desativar') {
      console.info("Use window.__planoPlus('ativar') ou window.__planoPlus('desativar').");
      return;
    }

    localStorage.setItem(PLAN_PLUS_STORAGE_KEY, acao === 'ativar' ? 'ativado' : 'desativado');
    window.location.reload();
  };
}
