export async function compressImageForUpload(
  file: File,
  maxDimension = 1280,
  quality = 0.82
): Promise<{ blob: Blob; previewUrl: string; mimeType: string }> {
  const previewUrl = URL.createObjectURL(file);

  // If already small (< 400KB) and standard image, skip re-encoding
  if (file.size < 400 * 1024 && (file.type === 'image/jpeg' || file.type === 'image/png')) {
    return { blob: file, previewUrl, mimeType: file.type };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width >= height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ blob: file, previewUrl, mimeType: file.type || 'image/jpeg' });
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve({ blob, previewUrl, mimeType: 'image/jpeg' });
          } else {
            resolve({ blob: file, previewUrl, mimeType: file.type || 'image/jpeg' });
          }
        },
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      resolve({ blob: file, previewUrl, mimeType: file.type || 'image/jpeg' });
    };
    img.src = previewUrl;
  });
}
