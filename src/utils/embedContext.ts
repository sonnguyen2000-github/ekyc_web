export type EmbedMode = 'iframe' | 'popup' | 'standalone';

export interface EmbedContext {
  mode: EmbedMode;
  /** Optional return URL passed via ?redirect_url= / ?back_link= / ?return_url= */
  redirectUrl: string;
  /** Human-readable CTA label ('Đóng' or 'Quay lại') */
  exitLabel: 'Đóng' | 'Quay lại';
  /** Whether auto-countdown exit/redirect should run after verification completes */
  canAutoExit: boolean;
}

export interface EkycPostMessagePayload {
  source: 'ekyc-web';
  event: 'ekyc:complete' | 'ekyc:cancel' | 'ekyc:close';
  session?: string;
  transactionId?: string;
  data?: unknown;
}

function normalizeRedirectUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('//')) return `${window.location.protocol}${trimmed}`;
  if (trimmed.startsWith('/')) return trimmed;
  return `https://${trimmed}`;
}

export function detectEmbedContext(): EmbedContext {
  const params = new URLSearchParams(window.location.search);
  const explicitMode = (params.get('mode') || params.get('embed') || '')
    .trim()
    .toLowerCase();
  const redirectUrl = normalizeRedirectUrl(
    params.get('redirect_url') ||
      params.get('back_link') ||
      params.get('return_url') ||
      ''
  );

  let isInIframe = false;
  try {
    isInIframe = window.self !== window.top;
  } catch {
    // Cross-origin frame access throws SecurityError -> definitely inside an iframe
    isInIframe = true;
  }

  const hasOpener = Boolean(window.opener && !window.opener.closed);

  let mode: EmbedMode = 'standalone';
  if (explicitMode === 'iframe') {
    mode = 'iframe';
  } else if (explicitMode === 'popup') {
    mode = 'popup';
  } else if (isInIframe) {
    mode = 'iframe';
  } else if (hasOpener) {
    mode = 'popup';
  }

  const exitLabel: 'Đóng' | 'Quay lại' =
    redirectUrl ? 'Quay lại' : mode === 'iframe' || mode === 'popup' ? 'Đóng' : 'Quay lại';

  const canAutoExit = mode === 'iframe' || mode === 'popup' || Boolean(redirectUrl);

  return {
    mode,
    redirectUrl,
    exitLabel,
    canAutoExit,
  };
}

export function postMessageToHost(payload: EkycPostMessagePayload): void {
  try {
    if (window.parent && window.parent !== window.self) {
      window.parent.postMessage(payload, '*');
    }
  } catch {
    // ignore cross-origin postMessage errors
  }

  try {
    if (window.opener && !window.opener.closed) {
      window.opener.postMessage(payload, '*');
    }
  } catch {
    // ignore opener postMessage errors
  }
}

/**
 * Executes the appropriate exit action for iframe, popup/new-tab, or redirect URL.
 * Returns `false` if the browser prevented closing a standalone tab.
 */
export function executeEmbedExit(
  ctx: EmbedContext,
  payload: EkycPostMessagePayload
): boolean {
  postMessageToHost(payload);

  if (ctx.mode === 'iframe') {
    // Host page listening to `ekyc:close` / `ekyc:complete` will close the iframe
    return true;
  }

  if (ctx.redirectUrl) {
    window.location.assign(ctx.redirectUrl);
    return true;
  }

  if (ctx.mode === 'popup') {
    window.close();
    // If window.close() was blocked by browser policy, fallback to history.back() when possible
    window.setTimeout(() => {
      if (!window.closed && window.history.length > 1) {
        window.history.back();
      }
    }, 150);
    return true;
  }

  if (window.history.length > 1) {
    window.history.back();
    return true;
  }

  return false;
}
