function triggerDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function downloadText(
  filename: string,
  content: string,
  mime = 'text/plain;charset=utf-8',
): void {
  triggerDownload(filename, new Blob([content], { type: mime }));
}

export function downloadBinary(
  filename: string,
  bytes: Uint8Array,
  mime = 'application/octet-stream',
): void {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  triggerDownload(filename, new Blob([buffer], { type: mime }));
}
