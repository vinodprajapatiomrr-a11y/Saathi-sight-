export interface CapturedImage {
  base64: string;
  mimeType: 'image/jpeg';
  dataUrl: string;
}

const MAX_DIMENSION = 800;
const JPEG_QUALITY = 0.74;

export function captureVideoFrame(video: HTMLVideoElement): CapturedImage | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  const scale = Math.min(1, MAX_DIMENSION / Math.max(vw, vh));
  const width = Math.max(1, Math.round(vw * scale));
  const height = Math.max(1, Math.round(vh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  const base64 = dataUrl.split(',')[1] ?? '';
  if (!base64) return null;

  return { base64, mimeType: 'image/jpeg', dataUrl };
}

export function processUploadedFile(file: File): Promise<CapturedImage> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select an image file.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Could not read the selected image.'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('The selected image could not be opened.'));
      img.onload = () => {
        const iw = img.naturalWidth;
        const ih = img.naturalHeight;
        if (!iw || !ih) {
          reject(new Error('The selected image appears to be empty.'));
          return;
        }

        const scale = Math.min(1, MAX_DIMENSION / Math.max(iw, ih));
        const width = Math.max(1, Math.round(iw * scale));
        const height = Math.max(1, Math.round(ih * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Unable to prepare the image in this browser.'));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
        const base64 = dataUrl.split(',')[1] ?? '';
        if (!base64) {
          reject(new Error('Unable to convert the image.'));
          return;
        }

        resolve({ base64, mimeType: 'image/jpeg', dataUrl });
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
