import type { EkycSessionData } from '../types/ekyc';

export interface EkycServerConfig {
  /** Base match endpoint (mirrors Android `AppConfig.getApiServerUrl()`) */
  matchUrl: string;
  /** Separate video upload endpoint (mirrors Android `AppConfig.getVideoUploadUrl()`) */
  videoUploadUrl: string;
  apiKey: string;
  session?: string;
  origin?: string;
  customData?: string;
}

export interface EkycSubmitResult {
  mode: 'demo' | 'live';
  transactionId: string;
  cardType: string;
  filesSummary: {
    name: string;
    field: string;
    mimeType: string;
    sizeBytes: number;
  }[];
  rawResponse?: unknown;
}

/**
 * Builds the exact `multipart/form-data` payload expected by the existing eKYC server
 * (ported directly from `NationalIdRepository.java` lines 305-368).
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
 * Builds the separate video upload `multipart/form-data` payload
 * (ported directly from `NationalIdRepository.java` `sendVideoFile`).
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
 * Demo-mode submission: packages and validates all captured assets without calling a remote server.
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
 * Live-mode submission ready to connect to your existing eKYC server:
 * 1) POST images to `matchUrl` -> receive `transaction_id`
 * 2) POST liveness video to `videoUploadUrl` with `transaction`
 */
export async function submitEkycToServer(
  data: EkycSessionData,
  config: EkycServerConfig
): Promise<EkycSubmitResult> {
  if (!data.frontCard || !data.liveness) {
    throw new Error('Dữ liệu eKYC chưa đầy đủ');
  }

  const matchForm = buildMatchFormData(data, config);
  const matchRes = await fetch(config.matchUrl, {
    method: 'POST',
    headers: { 'api-key': config.apiKey },
    body: matchForm,
  });

  if (!matchRes.ok) {
    throw new Error(`Match API lỗi (${matchRes.status}): ${matchRes.statusText}`);
  }

  const matchJson = (await matchRes.json()) as {
    transaction_id?: string;
    transactionId?: string;
  };
  const transactionId =
    matchJson.transaction_id || matchJson.transactionId || `TX-${Date.now()}`;

  if (config.videoUploadUrl) {
    const videoForm = buildVideoFormData(
      data.liveness.videoBlob,
      data.liveness.videoMimeType,
      transactionId
    );
    const videoRes = await fetch(config.videoUploadUrl, {
      method: 'POST',
      headers: { 'api-key': config.apiKey },
      body: videoForm,
    });
    if (!videoRes.ok) {
      throw new Error(`Video upload lỗi (${videoRes.status}): ${videoRes.statusText}`);
    }
  }

  const demoSummary = await submitEkycDemo(data);
  return {
    ...demoSummary,
    mode: 'live',
    transactionId,
    rawResponse: matchJson,
  };
}
