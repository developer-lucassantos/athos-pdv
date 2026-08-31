const TOAST_EVENT = 'athos:toast';

export function notify(options = {}) {
  if (typeof window === 'undefined') return;
  const detail = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type: options.type || 'info',
    title: options.title || '',
    message: options.message || '',
    duration: Number.isFinite(options.duration) ? options.duration : 4200,
    actionLabel: options.actionLabel || '',
    onAction: typeof options.onAction === 'function' ? options.onAction : null,
  };
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail }));
}

export function notifySuccess(message, title = 'Sucesso') {
  notify({ type: 'success', title, message });
}

export function notifyError(message, title = 'Atenção') {
  notify({ type: 'error', title, message, duration: 5200 });
}

export function notifyInfo(message, title = 'Informação') {
  notify({ type: 'info', title, message });
}

export function onToast(handler) {
  if (typeof window === 'undefined') return () => {};
  const listener = (event) => handler(event.detail);
  window.addEventListener(TOAST_EVENT, listener);
  return () => window.removeEventListener(TOAST_EVENT, listener);
}
