import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';

export type SelfieKind = 'activation' | 'duty_start' | 'duty_end';

export function dataUrlToJpegBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  if (parts.length !== 2) {
    throw new Error('Invalid image capture payload.');
  }
  const byteString = atob(parts[1]);
  const ab = new ArrayBuffer(byteString.length);
  const ia = new Uint8Array(ab);
  for (let i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i);
  }
  return new Blob([ab], { type: 'image/jpeg' });
}

export async function uploadLiveSelfieToStorage(params: {
  uid: string;
  kind: SelfieKind;
  dataUrl: string;
  capturedAtMs: number;
}): Promise<{ downloadUrl: string; storagePath: string }> {
  const blob = dataUrlToJpegBlob(params.dataUrl);
  const storagePath = `selfies/${params.uid}/${params.kind}_${params.capturedAtMs}.jpg`;
  const storageRef = ref(storage, storagePath);

  await uploadBytes(storageRef, blob, {
    contentType: 'image/jpeg',
    customMetadata: {
      captureSource: 'live_front_camera',
      kind: params.kind,
      capturedAtMs: String(params.capturedAtMs),
    },
  });

  const downloadUrl = await getDownloadURL(storageRef);
  return { downloadUrl, storagePath };
}
