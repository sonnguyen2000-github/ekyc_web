import type { EkycSessionData } from '../types/ekyc';

export const DEFAULT_API_BASE_URL = import.meta.env.DEV
  ? '/api-ekyc'
  : 'https://ekyc.mdcsoftware.com.vn/api';

/*
// Commented off: WebSocket session creation is handled by the host backend in production
export const PROD_WS_URL = 'wss://ekyc.mdcsoftware.com.vn/ws';

export function createTestSessionViaWs(
  wsUrl = PROD_WS_URL,
  apiKey = '',
  customData = ''
): Promise<string> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const ws = new WebSocket(wsUrl);

    const timeoutId = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          ws.close();
        } catch {
          // ignore
        }
        reject(new Error('Hết thời gian kết nối WebSocket tạo session (15s)'));
      }
    }, 15_000);

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          action: 'create_check',
          api_key: apiKey,
          origin: 'web',
          custom_data: customData,
        })
      );
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          action?: string;
          Result?: string;
          Reason?: string;
          session?: string | number;
        };
        if (msg.action === 'create_check') {
          settled = true;
          window.clearTimeout(timeoutId);
          ws.close();
          if (msg.Result === 'Success' && msg.session !== undefined && msg.session !== null) {
            resolve(String(msg.session));
          } else {
            reject(new Error(msg.Reason || 'Server từ chối tạo session'));
          }
        }
      } catch (err) {
        settled = true;
        window.clearTimeout(timeoutId);
        ws.close();
        reject(err instanceof Error ? err : new Error('Phản hồi WebSocket không hợp lệ'));
      }
    };

    ws.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timeoutId);
        reject(new Error(`Không thể kết nối WebSocket tới ${wsUrl}`));
      }
    };
  });
}
*/

export function normalizeProxyUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed.replace(/^http:\/\//i, '')}`;
}

export interface EkycServerConfig {
  /** Base API URL (from ?proxy_url=... or DEFAULT_API_BASE_URL) */
  apiBaseUrl: string;
  /** Optional Session ID received from URL query (?session=...) */
  session?: string;
  /** Optional API key (omitted when authenticating via partner proxy_url) */
  apiKey?: string;
  origin?: string;
  customData?: string;
}

export interface EkycUserOcr {
  Fullname?: string;
  Number?: string;
  Birthday?: string;
  PermanentAddress?: string;
  Gender?: string;
  Nationality?: string;
  PlaceOfOrigin?: string;
  ExpiredDate?: string;
  [key: string]: unknown;
}

export interface EkycVerifyResponse {
  Result?: string;
  Reason?: string;
  Match?: string;
  Score?: number;
  TransactionID?: string;
  transaction_id?: string;
  transactionId?: string;
  User?: EkycUserOcr;
  [key: string]: unknown;
}

export interface EkycSubmitResult {
  mode: 'demo' | 'live';
  transactionId: string;
  session?: string;
  cardType: string;
  videoUploadStatus?: 'uploaded' | 'skipped' | 'failed';
  videoUploadMessage?: string;
  filesSummary: {
    name: string;
    field: string;
    mimeType: string;
    sizeBytes: number;
  }[];
  verifyResponse?: EkycVerifyResponse;
}

/**
 * Builds the `multipart/form-data` payload for `/v2/verify`
 * (ported from `NationalIdRepository.java`).
 */
export function buildMatchFormData(
  data: EkycSessionData,
  config?: Partial<EkycServerConfig>
): FormData {
  if (!data.frontCard || !data.liveness) {
    throw new Error('Thiếu ảnh CCCD mặt trước hoặc dữ liệu Liveness');
  }

  const form = new FormData();
  form.append('liveness_img', data.liveness.straightFace.blob, 'liveness_img.jpg');
  form.append('front_img', data.frontCard.blob, 'front_img.jpg');
  form.append('platform', 'web');
  form.append('card_type', data.frontCard.cardType);

  if (data.backCard && data.frontCard.cardType !== 'PASSPORT') {
    form.append('back_img', data.backCard.blob, 'back_img.jpg');
  }

  data.liveness.challengeSnapshots.forEach((snap, idx) => {
    form.append(`liveness_${idx + 1}`, snap.blob, `liveness_${idx + 1}.jpg`);
  });

  if (config?.session) form.append('session', config.session);
  if (config?.origin) form.append('origin', config.origin);
  if (config?.customData) form.append('custom_data', config.customData);

  return form;
}

/**
 * Builds the separate video upload `multipart/form-data` payload for `/v2/upload_video`.
 */
export function buildVideoFormData(
  videoBlob: Blob,
  videoMimeType: string,
  transactionId: string
): FormData {
  const ext = videoMimeType.includes('mp4') ? 'mp4' : 'webm';
  const form = new FormData();
  form.append('verify_video', videoBlob, `liveness_video.${ext}`);
  form.append('transaction', transactionId);
  return form;
}

/**
 * Demo-mode packaging: validates all captured assets locally without calling a remote server.
 */
export async function submitEkycDemo(data: EkycSessionData): Promise<EkycSubmitResult> {
  if (!data.frontCard || !data.liveness) {
    throw new Error('Dữ liệu eKYC chưa đầy đủ');
  }

  const filesSummary: EkycSubmitResult['filesSummary'] = [
    {
      name: 'front_img.jpg',
      field: 'front_img',
      mimeType: data.frontCard.blob.type || 'image/jpeg',
      sizeBytes: data.frontCard.blob.size,
    },
  ];

  if (data.backCard) {
    filesSummary.push({
      name: 'back_img.jpg',
      field: 'back_img',
      mimeType: data.backCard.blob.type || 'image/jpeg',
      sizeBytes: data.backCard.blob.size,
    });
  }

  filesSummary.push({
    name: 'liveness_img.jpg',
    field: 'liveness_img',
    mimeType: data.liveness.straightFace.blob.type || 'image/jpeg',
    sizeBytes: data.liveness.straightFace.blob.size,
  });

  data.liveness.challengeSnapshots.forEach((snap, idx) => {
    filesSummary.push({
      name: `liveness_${idx + 1}.jpg`,
      field: `liveness_${idx + 1}`,
      mimeType: snap.blob.type || 'image/jpeg',
      sizeBytes: snap.blob.size,
    });
  });

  const ext = data.liveness.videoMimeType.includes('mp4') ? 'mp4' : 'webm';
  filesSummary.push({
    name: `liveness_video.${ext}`,
    field: 'verify_video (separate upload)',
    mimeType: data.liveness.videoMimeType,
    sizeBytes: data.liveness.videoBlob.size,
  });

  return {
    mode: 'demo',
    transactionId: `DEMO-${Date.now()}`,
    cardType: data.frontCard.cardType,
    filesSummary,
  };
}

/**
 * Submits verification to either the partner's `proxy_url` (no API key header needed)
 * or directly to `DEFAULT_API_BASE_URL` (with user-supplied `api_key` / `session`).
 */
export async function submitEkycToServer(
  data: EkycSessionData,
  config: EkycServerConfig
): Promise<EkycSubmitResult> {
  if (!data.frontCard || !data.liveness) {
    throw new Error('Dữ liệu eKYC chưa đầy đủ');
  }

  const sessionStr = String(config.session ?? '').trim();
  const apiKeyStr = String(config.apiKey ?? '').trim();
  const base = (config.apiBaseUrl || DEFAULT_API_BASE_URL).replace(/\/+$/, '');

  const headers: Record<string, string> = {};
  if (apiKeyStr) {
    headers['api-key'] = apiKeyStr;
  }

  const matchForm = buildMatchFormData(data, {
    ...config,
    session: sessionStr || undefined,
  });
  const matchRes = await fetch(`${base}/v2/verify`, {
    method: 'POST',
    headers,
    body: matchForm,
  });

  if (!matchRes.ok) {
    const errText = await matchRes.text().catch(() => '');
    throw new Error(
      `Verify API lỗi (${matchRes.status}): ${errText || matchRes.statusText}`
    );
  }

  const verifyJson = (await matchRes.json()) as EkycVerifyResponse;
  const transactionId =
    verifyJson.TransactionID || verifyJson.transaction_id || verifyJson.transactionId || '';

  let videoUploadStatus: EkycSubmitResult['videoUploadStatus'] = 'skipped';
  let videoUploadMessage: string | undefined;

  if (transactionId) {
    try {
      const videoForm = buildVideoFormData(
        data.liveness.videoBlob,
        data.liveness.videoMimeType,
        transactionId
      );
      const videoRes = await fetch(`${base}/v2/upload_video`, {
        method: 'POST',
        headers,
        body: videoForm,
      });
      if (!videoRes.ok) {
        videoUploadStatus = 'failed';
        videoUploadMessage = `HTTP ${videoRes.status} ${videoRes.statusText}`;
      } else {
        videoUploadStatus = 'uploaded';
      }
    } catch (err) {
      videoUploadStatus = 'failed';
      videoUploadMessage = err instanceof Error ? err.message : 'Lỗi upload video';
    }
  } else {
    videoUploadMessage = 'Server không trả về TransactionID để upload video';
  }

  const demoSummary = await submitEkycDemo(data);
  return {
    ...demoSummary,
    mode: 'live',
    session: sessionStr || undefined,
    transactionId: transactionId || 'N/A',
    videoUploadStatus,
    videoUploadMessage,
    verifyResponse: verifyJson,
  };
}
