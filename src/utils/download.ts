function parseFilenameFromContentDisposition(header: string | null): string | null {
  if (!header) return null;
  const utf8Match = header.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ''));
    } catch {
      // Ignore malformed encoding
    }
  }
  const plainMatch = header.match(/filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\s]+)/i);
  const raw = (plainMatch?.[1] || plainMatch?.[2] || '').trim();
  return raw || null;
}

export async function downloadMediaViaProxy(
  targetUrl: string,
  preferredName?: string
): Promise<void> {
  const safeBase = (preferredName || 'medya')
    .replace(/[\r\n\0<>:"/\\|?*]+/g, ' ')
    .trim()
    .slice(0, 80);

  const proxyUrl = `/api/media-download?url=${encodeURIComponent(targetUrl)}&name=${encodeURIComponent(
    safeBase || 'medya'
  )}`;

  const response = await fetch(proxyUrl);
  if (!response.ok) {
    let message = 'Dosya veya medya bu bağlantıdan indirilemedi.';
    try {
      const data = (await response.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      // Ignore JSON parse error
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  const contentDisposition = response.headers.get('content-disposition');
  const headerName = parseFilenameFromContentDisposition(contentDisposition);
  const fallbackName = safeBase || 'indirilen-dosya';
  const fileName = headerName || fallbackName;

  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 2000);
}
