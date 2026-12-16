import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { Response as ExpressResponse } from 'express';
import { isSafeHttpUrl } from './src/types/chat.ts';
import type { LinkPreview } from './src/types/chat.ts';

const FETCH_TIMEOUT_MS = 12_000;
const DOWNLOAD_TIMEOUT_MS = 60_000;
const MAX_DOWNLOAD_BYTES = 250 * 1024 * 1024;
const MAX_HTML_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const CRAWLER_USER_AGENT = 'WhatsApp/2.23.20.0 A';
const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 300;

interface CacheEntry {
  preview: LinkPreview | null;
  expiresAt: number;
}

const previewCache = new Map<string, CacheEntry>();

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 TEST-NET
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  const kind = net.isIP(clean);
  if (kind === 4) {
    return isPrivateOrReservedIpv4(clean);
  }
  if (kind === 6) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('::ffff:')) {
      const mapped = clean.slice(7);
      if (net.isIP(mapped) === 4) {
        return isPrivateOrReservedIpv4(mapped);
      }
      return true;
    }
    if (clean.startsWith('fc') || clean.startsWith('fd')) return true; // Unique local fc00::/7
    if (
      clean.startsWith('fe8') ||
      clean.startsWith('fe9') ||
      clean.startsWith('fea') ||
      clean.startsWith('feb')
    ) {
      return true; // Link-local fe80::/10
    }
    if (clean.startsWith('ff')) return true; // Multicast
    return false;
  }
  return true;
}

async function validatePublicHttpUrl(rawUrl: string): Promise<URL | null> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  if (parsed.username || parsed.password) {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return null;
  }

  const strippedHost = host.replace(/^\[|\]$/g, '');
  if (net.isIP(strippedHost)) {
    return isPrivateOrReservedIp(strippedHost) ? null : parsed;
  }

  try {
    const records = await dns.lookup(strippedHost, { all: true });
    if (!records || records.length === 0) return null;
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseTagAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z0-9:_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(tag)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = decodeHtmlEntities(val);
  }
  return attrs;
}

function resolveSafeAssetUrl(candidate: string | undefined, baseUrl: string): string | null {
  if (!candidate || !candidate.trim()) return null;
  try {
    const unescaped = candidate
      .trim()
      .replace(/&amp;/gi, '&')
      .replace(/\\u002F/gi, '/')
      .replace(/\\u0026/gi, '&')
      .replace(/\\\//g, '/');
    const resolved = new URL(unescaped, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    return resolved.toString().slice(0, 700);
  } catch {
    return null;
  }
}

function isPinterestHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'pin.it' ||
    h.endsWith('.pin.it') ||
    /(?:^|\.)pinterest\.[a-z.]+$/i.test(h)
  );
}

function unwrapPinterestPinUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (!isPinterestHost(parsed.hostname)) return null;
    const directMatch = parsed.pathname.match(/^\/pin\/(\d{6,25})/i);
    if (directMatch?.[1] && (parsed.pathname.includes('/sent') || parsed.searchParams.has('invite_code'))) {
      return `https://www.pinterest.com/pin/${directMatch[1]}/`;
    }
    const nextParam = parsed.searchParams.get('next');
    if (nextParam) {
      const decoded = decodeURIComponent(nextParam);
      const nextMatch = decoded.match(/\/pin\/(\d{6,25})/i);
      if (nextMatch?.[1]) {
        return `https://www.pinterest.com/pin/${nextMatch[1]}/`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function selectUserAgentForUrl(url: URL): string {
  return isPinterestHost(url.hostname) ? CRAWLER_USER_AGENT : BROWSER_USER_AGENT;
}

function extractYouTubeVideoId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\.|^m\./, '');
  if (host === 'youtu.be') {
    const seg = url.pathname.split('/').filter(Boolean)[0];
    return seg && /^[a-zA-Z0-9_-]{6,20}$/.test(seg) ? seg : null;
  }
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const v = url.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;
    const parts = url.pathname.split('/').filter(Boolean);
    if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1]) {
      return /^[a-zA-Z0-9_-]{6,20}$/.test(parts[1]) ? parts[1] : null;
    }
  }
  return null;
}

function isKnownVideoHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^www\.|^m\./, '');
  return (
    h === 'youtube.com' ||
    h === 'youtu.be' ||
    h === 'vimeo.com' ||
    h === 'tiktok.com' ||
    h === 'twitch.tv' ||
    h === 'dailymotion.com'
  );
}

async function fetchTextCapped(response: globalThis.Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    const text = await response.text();
    return text.slice(0, maxBytes);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < maxBytes) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    const remaining = maxBytes - total;
    chunks.push(value.byteLength > remaining ? value.subarray(0, remaining) : value);
    total += value.byteLength;
    if (total >= maxBytes) {
      await reader.cancel().catch(() => undefined);
      break;
    }
  }
  const combined = Buffer.concat(chunks);
  return combined.toString('utf8');
}

function parseMetadataFromHtml(html: string, finalUrl: string): LinkPreview {
  const parsedFinal = new URL(finalUrl);
  const domain = parsedFinal.hostname.replace(/^www\./i, '');

  const metaMap = new Map<string, string>();
  const metaRegex = /<meta\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = metaRegex.exec(html)) !== null) {
    const attrs = parseTagAttributes(m[0]);
    const key = (attrs.property || attrs.name || attrs.itemprop || '').toLowerCase();
    const content = attrs.content;
    if (key && content && !metaMap.has(key)) {
      metaMap.set(key, content);
    }
  }

  let faviconCandidate: string | undefined;
  let linkImageCandidate: string | undefined;
  const linkRegex = /<link\b[^>]*>/gi;
  while ((m = linkRegex.exec(html)) !== null) {
    const attrs = parseTagAttributes(m[0]);
    const rel = (attrs.rel || '').toLowerCase();
    const href = attrs.href;
    if (!href) continue;
    if (rel.includes('icon') && !faviconCandidate) {
      faviconCandidate = href;
    } else if (rel === 'image_src' && !linkImageCandidate) {
      linkImageCandidate = href;
    }
  }

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const rawHtmlTitle = titleMatch ? decodeHtmlEntities(titleMatch[1]) : '';

  const title = (
    metaMap.get('og:title') ||
    metaMap.get('twitter:title') ||
    rawHtmlTitle ||
    domain
  ).slice(0, 180);

  const description = (
    metaMap.get('og:description') ||
    metaMap.get('twitter:description') ||
    metaMap.get('description') ||
    ''
  ).slice(0, 320);

  const siteName = (metaMap.get('og:site_name') || domain).slice(0, 80);

  const imageUrl =
    resolveSafeAssetUrl(
      metaMap.get('og:image:secure_url') ||
        metaMap.get('og:image') ||
        metaMap.get('twitter:image') ||
        metaMap.get('twitter:image:src') ||
        linkImageCandidate,
      finalUrl
    ) || null;

  const faviconUrl =
    resolveSafeAssetUrl(faviconCandidate, finalUrl) ||
    `${parsedFinal.origin}/favicon.ico`;

  const ogType = (metaMap.get('og:type') || '').toLowerCase();
  const ogVideoType = (metaMap.get('og:video:type') || '').toLowerCase();
  const rawMediaCandidates: (string | undefined)[] = [
    metaMap.get('og:video:secure_url'),
    metaMap.get('og:video:url'),
    metaMap.get('og:video'),
    metaMap.get('twitter:player:stream'),
    metaMap.get('og:audio:secure_url'),
    metaMap.get('og:audio:url'),
    metaMap.get('og:audio'),
    metaMap.get('contenturl'),
  ];

  // Scan JSON-LD and embedded JSON video/media keys (Pinterest, Vimeo, Reddit, TikTok, etc.)
  const jsonMediaKeyRegex =
    /"(?:contentUrl|playbackUrl|video_url|videoUrl|mp4Url|hd_url|sd_url|fallback_url|playAddr|downloadAddr|hls_url)"\s*:\s*"(https?:[^"]+)"/gi;
  let jsonMatch: RegExpExecArray | null;
  while ((jsonMatch = jsonMediaKeyRegex.exec(html)) !== null) {
    rawMediaCandidates.push(
      jsonMatch[1]
        .replace(/\\u002F/gi, '/')
        .replace(/\\u0026/gi, '&')
        .replace(/\\\//g, '/')
    );
  }

  // Direct inline .mp4/.webm/.mov/.m3u8 URLs inside <script> or HTML attributes
  const directMediaUrlRegex =
    /https?:\/\/[^\s"'<>\\`]+?\.(?:mp4|webm|mov|m4v|m3u8)(?:\?[^\s"'<>\\`]*)?/gi;
  let directMatch: RegExpExecArray | null;
  const regexMatches: string[] = [];
  while ((directMatch = directMediaUrlRegex.exec(html)) !== null && regexMatches.length < 25) {
    regexMatches.push(
      directMatch[0]
        .replace(/\\u002F/gi, '/')
        .replace(/\\u0026/gi, '&')
        .replace(/\\\//g, '/')
    );
  }
  for (const u of regexMatches) {
    rawMediaCandidates.push(u);
  }

  // Scan inline <video>, <source>, <audio> tags for direct downloadable streams
  const mediaTagRegex = /<(?:video|source|audio)\b[^>]*>/gi;
  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = mediaTagRegex.exec(html)) !== null) {
    const attrs = parseTagAttributes(tagMatch[0]);
    if (attrs.src) rawMediaCandidates.push(attrs.src);
    if (attrs['data-src']) rawMediaCandidates.push(attrs['data-src']);
  }

  // Scan <a href> links that point directly to downloadable media or archive/document files
  const anchorRegex = /<a\b[^>]*>/gi;
  const rawAnchorDocCandidates: string[] = [];
  while ((tagMatch = anchorRegex.exec(html)) !== null) {
    const attrs = parseTagAttributes(tagMatch[0]);
    if (attrs.href) {
      rawAnchorDocCandidates.push(attrs.href);
    }
  }

  let mediaUrl: string | null = null;
  let mediaMimeType: string | null = null;
  let hlsFallbackUrl: string | null = null;

  const isVideoPath = (p: string) => /\.(mp4|webm|mov|m4v|ogv|mkv|avi)$/i.test(p);
  const isHlsPath = (p: string) => /\.m3u8$/i.test(p);
  const isAudioPath = (p: string) => /\.(mp3|m4a|ogg|wav|aac|flac)$/i.test(p);
  const isDocPath = (p: string) =>
    /\.(pdf|zip|rar|7z|tar|gz|apk|xapk|dwg|dxf|psd|stl|docx?|xlsx?|pptx?|csv)$/i.test(p);

  for (const candidate of rawMediaCandidates) {
    const resolved = resolveSafeAssetUrl(candidate, finalUrl);
    if (!resolved) continue;
    const lowerPath = new URL(resolved).pathname.toLowerCase();
    const isDirectVideoFile = isVideoPath(lowerPath);
    const isHlsFile = isHlsPath(lowerPath);
    const isDirectAudioFile = isAudioPath(lowerPath);
    const isDirectDocFile = isDocPath(lowerPath);
    const hasVideoOgType = ogVideoType.startsWith('video/') || ogVideoType.startsWith('audio/');
    const isOgVideoTag =
      candidate === rawMediaCandidates[0] ||
      candidate === rawMediaCandidates[1] ||
      candidate === rawMediaCandidates[2] ||
      candidate === rawMediaCandidates[3];

    if (isHlsFile) {
      if (!hlsFallbackUrl) hlsFallbackUrl = resolved;
      continue;
    }

    if (
      isDirectVideoFile ||
      isDirectAudioFile ||
      isDirectDocFile ||
      (hasVideoOgType && isOgVideoTag)
    ) {
      mediaUrl = resolved;
      mediaMimeType = isDirectAudioFile
        ? 'audio/mpeg'
        : isDirectVideoFile
          ? 'video/mp4'
          : isDirectDocFile
            ? 'application/octet-stream'
            : ogVideoType || 'video/mp4';
      break;
    }
  }

  if (!mediaUrl && hlsFallbackUrl) {
    mediaUrl = hlsFallbackUrl;
    mediaMimeType = 'video/mp4';
  }

  if (!mediaUrl) {
    for (const candidate of rawAnchorDocCandidates) {
      const resolved = resolveSafeAssetUrl(candidate, finalUrl);
      if (!resolved) continue;
      const lowerPath = new URL(resolved).pathname.toLowerCase();
      if (isVideoPath(lowerPath) || isAudioPath(lowerPath) || isDocPath(lowerPath)) {
        mediaUrl = resolved;
        mediaMimeType = isAudioPath(lowerPath)
          ? 'audio/mpeg'
          : isVideoPath(lowerPath)
            ? 'video/mp4'
            : 'application/octet-stream';
        break;
      }
    }
  }

  const resolvedMediaPath = mediaUrl ? new URL(mediaUrl).pathname.toLowerCase() : '';
  const hasOgVideo = Boolean(
    (mediaUrl && (isVideoPath(resolvedMediaPath) || isHlsPath(resolvedMediaPath))) ||
      metaMap.get('og:video') ||
      metaMap.get('og:video:url')
  );
  const mediaType: LinkPreview['mediaType'] =
    hasOgVideo || ogType.includes('video') || isKnownVideoHost(domain)
      ? 'video'
      : ogType.includes('article')
        ? 'article'
        : 'website';

  return {
    url: finalUrl,
    title,
    description,
    siteName,
    domain,
    imageUrl,
    faviconUrl,
    mediaUrl,
    mediaMimeType,
    mediaType,
  };
}

function setCachedPreview(key: string, preview: LinkPreview | null) {
  if (previewCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = previewCache.keys().next().value;
    if (oldestKey) previewCache.delete(oldestKey);
  }
  previewCache.set(key, {
    preview,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

export async function fetchLinkPreview(rawUrl: string): Promise<LinkPreview | null> {
  const initialParsed = await validatePublicHttpUrl(rawUrl);
  if (!initialParsed) return null;

  const cacheKey = initialParsed.toString();
  const cached = previewCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.preview;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    let currentUrl = initialParsed.toString();
    let response: globalThis.Response | null = null;

    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const checked = await validatePublicHttpUrl(currentUrl);
      if (!checked) {
        setCachedPreview(cacheKey, null);
        return null;
      }

      response = await fetch(checked.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': selectUserAgentForUrl(checked),
          Accept: 'text/html,application/xhtml+xml,video/*,audio/*,image/*;q=0.9,*/*;q=0.8',
          'Accept-Language': 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        await response.body?.cancel().catch(() => undefined);
        if (!location || hop === MAX_REDIRECTS) {
          response = null;
          break;
        }
        currentUrl = new URL(location, checked).toString();
        continue;
      }

      // If Pinterest redirected to a /sent/ invite wrapper or /login/?next=/pin/<ID>/, unwrap to the canonical pin page
      const unwrappedPin = unwrapPinterestPinUrl(checked.toString());
      if (unwrappedPin && unwrappedPin !== checked.toString() && hop < MAX_REDIRECTS) {
        await response.body?.cancel().catch(() => undefined);
        currentUrl = unwrappedPin;
        continue;
      }
      break;
    }

    const finalParsed = new URL(currentUrl);
    const domain = finalParsed.hostname.replace(/^www\./i, '');
    const ytId = extractYouTubeVideoId(finalParsed);

    if (!response || !response.ok) {
      if (ytId) {
        const ytFallback = await buildYouTubeFallback(finalParsed.toString(), ytId, controller.signal);
        if (ytFallback) {
          setCachedPreview(cacheKey, ytFallback);
          return ytFallback;
        }
      }
      return null;
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const contentDisposition = response.headers.get('content-disposition');
    const isAttachmentHeader = Boolean(
      contentDisposition &&
        (contentDisposition.toLowerCase().includes('attachment') ||
          contentDisposition.toLowerCase().includes('filename'))
    );

    if (contentType.startsWith('image/') && !contentType.includes('svg') && !isAttachmentHeader) {
      await response.body?.cancel().catch(() => undefined);
      const filePart =
        parseContentDispositionName(contentDisposition) ||
        decodeURIComponent(finalParsed.pathname.split('/').pop() || '') ||
        domain;
      const imagePreview: LinkPreview = {
        url: finalParsed.toString(),
        title: filePart.slice(0, 140),
        description: `Görsel bağlantısı · ${domain}`,
        siteName: domain,
        domain,
        imageUrl: finalParsed.toString(),
        faviconUrl: `${finalParsed.origin}/favicon.ico`,
        mediaUrl: finalParsed.toString(),
        mediaMimeType: contentType.split(';')[0].trim(),
        mediaType: 'image',
      };
      setCachedPreview(cacheKey, imagePreview);
      return imagePreview;
    }

    const isHlsPlaylist =
      contentType.includes('mpegurl') || finalParsed.pathname.toLowerCase().endsWith('.m3u8');

    if (contentType.startsWith('video/') || contentType.startsWith('audio/') || isHlsPlaylist) {
      await response.body?.cancel().catch(() => undefined);
      const filePart =
        parseContentDispositionName(contentDisposition) ||
        decodeURIComponent(finalParsed.pathname.split('/').pop() || '') ||
        domain;
      const isAudio = !isHlsPlaylist && contentType.startsWith('audio/');
      const videoPreview: LinkPreview = {
        url: finalParsed.toString(),
        title: filePart.slice(0, 140),
        description: `${isAudio ? 'Ses' : 'Video'} bağlantısı · ${domain}`,
        siteName: domain,
        domain,
        imageUrl: null,
        faviconUrl: `${finalParsed.origin}/favicon.ico`,
        mediaUrl: finalParsed.toString(),
        mediaMimeType: isHlsPlaylist ? 'video/mp4' : contentType.split(';')[0].trim(),
        mediaType: 'video',
      };
      setCachedPreview(cacheKey, videoPreview);
      return videoPreview;
    }

    const isHtmlResponse =
      !isAttachmentHeader &&
      (contentType.includes('text/html') || contentType.includes('application/xhtml+xml'));

    if (!isHtmlResponse && contentType) {
      await response.body?.cancel().catch(() => undefined);
      const filePart =
        parseContentDispositionName(contentDisposition) ||
        decodeURIComponent(finalParsed.pathname.split('/').pop() || '') ||
        domain;
      const docPreview: LinkPreview = {
        url: finalParsed.toString(),
        title: filePart.slice(0, 140),
        description: `İndirilebilir dosya (${contentType.split(';')[0].trim()}) · ${domain}`,
        siteName: domain,
        domain,
        imageUrl: null,
        faviconUrl: `${finalParsed.origin}/favicon.ico`,
        mediaUrl: finalParsed.toString(),
        mediaMimeType: contentType.split(';')[0].trim(),
        mediaType: 'website',
      };
      setCachedPreview(cacheKey, docPreview);
      return docPreview;
    }

    const html = await fetchTextCapped(response, MAX_HTML_BYTES);
    let preview = parseMetadataFromHtml(html, finalParsed.toString());

    // Vimeo public progressive MP4 or unencrypted HLS lookup
    if (
      !preview.mediaUrl &&
      (domain === 'vimeo.com' || domain === 'player.vimeo.com')
    ) {
      const vimeoIdMatch = finalParsed.pathname.match(/\/(?:video\/)?(\d{5,14})/);
      if (vimeoIdMatch?.[1]) {
        const vimeoMedia = await extractVimeoMediaUrl(vimeoIdMatch[1], controller.signal);
        if (vimeoMedia) {
          preview = {
            ...preview,
            mediaUrl: vimeoMedia,
            mediaMimeType: 'video/mp4',
            mediaType: 'video',
          };
        }
      }
    }

    if (ytId && (!preview.imageUrl || preview.title === 'YouTube' || preview.title === domain)) {
      const ytFallback = await buildYouTubeFallback(finalParsed.toString(), ytId, controller.signal);
      if (ytFallback) {
        preview = {
          ...preview,
          title:
            preview.title && preview.title !== 'YouTube' && preview.title !== domain
              ? preview.title
              : ytFallback.title,
          description: preview.description || ytFallback.description,
          imageUrl: preview.imageUrl || ytFallback.imageUrl,
          siteName: 'YouTube',
          mediaType: 'video',
        };
      }
    }

    // Only keep preview if it adds real context (title different from raw domain or has image/desc)
    if (!preview.imageUrl && !preview.description && preview.title === domain) {
      return null;
    }

    setCachedPreview(cacheKey, preview);
    return preview;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function extractVimeoMediaUrl(videoId: string, signal: AbortSignal): Promise<string | null> {
  try {
    const configUrl = `https://player.vimeo.com/video/${videoId}/config`;
    const checked = await validatePublicHttpUrl(configUrl);
    if (!checked) return null;
    const res = await fetch(checked.toString(), {
      signal,
      headers: {
        'User-Agent': BROWSER_USER_AGENT,
        Referer: 'https://vimeo.com/',
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      request?: {
        files?: {
          progressive?: { url?: string; width?: number }[];
          hls?: {
            default_cdn?: string;
            cdns?: Record<string, { url?: string; avc_url?: string }>;
          };
        };
      };
    };
    const progressive = data?.request?.files?.progressive;
    if (Array.isArray(progressive) && progressive.length > 0) {
      const sorted = progressive
        .filter((item) => typeof item.url === 'string' && isSafeHttpUrl(item.url))
        .sort((a, b) => (b.width || 0) - (a.width || 0));
      if (sorted[0]?.url) return sorted[0].url;
    }

    const hls = data?.request?.files?.hls;
    if (hls?.cdns) {
      const cdnEntry = (hls.default_cdn && hls.cdns[hls.default_cdn]) || Object.values(hls.cdns)[0];
      const hlsCandidate = cdnEntry?.avc_url || cdnEntry?.url;
      if (
        typeof hlsCandidate === 'string' &&
        isSafeHttpUrl(hlsCandidate) &&
        !hlsCandidate.includes('/drm/') &&
        !hlsCandidate.includes('cbcs')
      ) {
        return hlsCandidate;
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function buildYouTubeFallback(
  videoUrl: string,
  videoId: string,
  signal: AbortSignal
): Promise<LinkPreview | null> {
  const thumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(videoUrl)}&format=json`;
    const res = await fetch(oembedUrl, { signal });
    if (res.ok) {
      const data = (await res.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
      return {
        url: videoUrl,
        title: (data.title || 'YouTube Videosu').slice(0, 180),
        description: data.author_name ? `${data.author_name} · YouTube` : 'YouTube videosu',
        siteName: 'YouTube',
        domain: 'youtube.com',
        imageUrl: isSafeHttpUrl(data.thumbnail_url) ? data.thumbnail_url : thumb,
        faviconUrl: 'https://www.youtube.com/favicon.ico',
        mediaType: 'video',
      };
    }
  } catch {
    // Fall back to thumbnail-only metadata
  }
  return {
    url: videoUrl,
    title: 'YouTube Videosu',
    description: 'YouTube video bağlantısı',
    siteName: 'YouTube',
    domain: 'youtube.com',
    imageUrl: thumb,
    faviconUrl: 'https://www.youtube.com/favicon.ico',
    mediaType: 'video',
  };
}

export function sanitizeLinkPreview(raw: unknown): LinkPreview | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.url !== 'string' || !isSafeHttpUrl(obj.url)) return null;

  const parsedUrl = new URL(obj.url.trim());
  const cleanText = (val: unknown, max: number) =>
    typeof val === 'string' ? val.replace(/[\r\n\t]+/g, ' ').trim().slice(0, max) : '';

  const title = cleanText(obj.title, 180) || parsedUrl.hostname;
  const description = cleanText(obj.description, 320);
  const siteName = cleanText(obj.siteName, 80) || parsedUrl.hostname.replace(/^www\./i, '');
  const domain = cleanText(obj.domain, 100) || parsedUrl.hostname.replace(/^www\./i, '');
  const imageUrl =
    typeof obj.imageUrl === 'string' && isSafeHttpUrl(obj.imageUrl)
      ? obj.imageUrl.trim().slice(0, 600)
      : null;
  const faviconUrl =
    typeof obj.faviconUrl === 'string' && isSafeHttpUrl(obj.faviconUrl)
      ? obj.faviconUrl.trim().slice(0, 600)
      : null;

  const mediaUrl =
    typeof obj.mediaUrl === 'string' && isSafeHttpUrl(obj.mediaUrl)
      ? obj.mediaUrl.trim().slice(0, 700)
      : null;
  const mediaMimeType =
    typeof obj.mediaMimeType === 'string'
      ? obj.mediaMimeType.replace(/[\r\n\t;]+.*$/g, '').trim().slice(0, 80) || null
      : null;

  const mediaType =
    obj.mediaType === 'video' ||
    obj.mediaType === 'image' ||
    obj.mediaType === 'article' ||
    obj.mediaType === 'website'
      ? obj.mediaType
      : 'website';

  return {
    url: parsedUrl.toString().slice(0, 800),
    title,
    description,
    siteName,
    domain,
    imageUrl,
    faviconUrl,
    mediaUrl,
    mediaMimeType,
    mediaType,
  };
}

function parseContentDispositionName(header: string | null): string | null {
  if (!header) return null;
  const utf8Match = header.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      const cleaned = decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ''))
        .replace(/[\r\n\0<>:"/\\|?*]/g, '_')
        .trim()
        .slice(0, 140);
      if (cleaned) return cleaned;
    } catch {
      // Ignore malformed UTF-8 filename
    }
  }
  const plainMatch = header.match(/filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\s]+)/i);
  const raw = (plainMatch?.[1] || plainMatch?.[2] || '')
    .replace(/[\r\n\0<>:"/\\|?*]/g, '_')
    .trim()
    .slice(0, 140);
  return raw || null;
}

function inferDownloadFilename(
  finalUrl: URL,
  contentType: string,
  contentDisposition: string | null,
  preferredName?: string
): string {
  const dispositionName = parseContentDispositionName(contentDisposition);
  const urlBase = decodeURIComponent(finalUrl.pathname.split('/').pop() || '')
    .replace(/[\r\n\0<>:"/\\|?*]/g, '_')
    .trim()
    .slice(0, 140);
  const cleanPreferred = (preferredName || '')
    .replace(/[\r\n\0<>:"/\\|?*]/g, '_')
    .trim()
    .slice(0, 140);

  let baseName =
    dispositionName ||
    (urlBase && urlBase.includes('.') ? urlBase : '') ||
    cleanPreferred ||
    urlBase ||
    `medya-${Date.now()}`;

  const cleanMime = contentType.split(';')[0].trim().toLowerCase();
  const mimeExtMap: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/bmp': 'bmp',
    'image/avif': 'avif',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
    'video/x-matroska': 'mkv',
    'video/x-msvideo': 'avi',
    'audio/mpeg': 'mp3',
    'audio/ogg': 'ogg',
    'audio/wav': 'wav',
    'audio/mp4': 'm4a',
    'audio/flac': 'flac',
    'application/pdf': 'pdf',
    'application/zip': 'zip',
    'application/x-rar-compressed': 'rar',
    'application/vnd.rar': 'rar',
    'application/x-7z-compressed': '7z',
    'application/vnd.android.package-archive': 'apk',
    'application/acad': 'dwg',
    'image/vnd.dwg': 'dwg',
    'application/json': 'json',
    'text/plain': 'txt',
    'text/csv': 'csv',
  };

  if (!baseName.includes('.') && mimeExtMap[cleanMime]) {
    baseName = `${baseName}.${mimeExtMap[cleanMime]}`;
  } else if (!baseName.includes('.') && urlBase.includes('.')) {
    const ext = urlBase.split('.').pop();
    if (ext && /^[a-z0-9]{1,10}$/i.test(ext)) {
      baseName = `${baseName}.${ext.toLowerCase()}`;
    }
  }
  return baseName;
}

async function fetchPublicUrlWithRedirects(
  startUrl: string,
  signal: AbortSignal
): Promise<{ response: globalThis.Response; finalUrl: string } | { errorStatus: number; errorMessage: string }> {
  let currentUrl = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const checked = await validatePublicHttpUrl(currentUrl);
    if (!checked) {
      return {
        errorStatus: hop === 0 ? 400 : 403,
        errorMessage:
          hop === 0
            ? 'Geçersiz veya erişime kapalı bağlantı.'
            : 'Bu adrese yönlendirme güvenlik nedeniyle engellendi.',
      };
    }

    const response = await fetch(checked.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal,
      headers: {
        'User-Agent': selectUserAgentForUrl(checked),
        Accept: '*/*',
        'Accept-Language': 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7',
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      await response.body?.cancel().catch(() => undefined);
      if (!location || hop === MAX_REDIRECTS) {
        return { errorStatus: 502, errorMessage: 'Medya yönlendirmesi tamamlanamadı.' };
      }
      currentUrl = new URL(location, checked).toString();
      continue;
    }

    const unwrappedPin = unwrapPinterestPinUrl(checked.toString());
    if (unwrappedPin && unwrappedPin !== checked.toString() && hop < MAX_REDIRECTS) {
      await response.body?.cancel().catch(() => undefined);
      currentUrl = unwrappedPin;
      continue;
    }

    return { response, finalUrl: checked.toString() };
  }
  return { errorStatus: 502, errorMessage: 'Medya yönlendirmesi aşıldı.' };
}

function runFfmpegHlsMux(hlsUrl: string, tmpFile: string, useAdtsFilter: boolean): Promise<void> {
  const args = [
    '-y',
    '-loglevel',
    'error',
    '-protocol_whitelist',
    'https,http,httpproxy,tls,tcp,crypto,file',
    '-i',
    hlsUrl,
    '-sn',
    '-c',
    'copy',
    ...(useAdtsFilter ? ['-bsf:a', 'aac_adtstoasc'] : []),
    '-fs',
    String(MAX_DOWNLOAD_BYTES),
    '-movflags',
    '+faststart',
    '-f',
    'mp4',
    tmpFile,
  ];

  return new Promise<void>((resolve, reject) => {
    const ff = spawn('/usr/bin/ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    ff.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 800) stderr += chunk.toString('utf8');
    });

    const timer = setTimeout(() => {
      ff.kill('SIGKILL');
      reject(new Error('HLS video indirme süresi doldu.'));
    }, DOWNLOAD_TIMEOUT_MS);

    ff.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    ff.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0 && fs.existsSync(tmpFile)) {
        resolve();
      } else {
        reject(new Error(stderr || 'HLS video akışı MP4 olarak paketlenemedi.'));
      }
    });
  });
}

async function streamHlsAsMp4(
  hlsUrl: string,
  playlistText: string,
  preferredName: string | undefined,
  res: ExpressResponse
): Promise<void> {
  if (
    /METHOD\s*=\s*SAMPLE-AES/i.test(playlistText) ||
    hlsUrl.includes('/drm/') ||
    hlsUrl.includes('drm/cbcs')
  ) {
    res.status(415).json({
      error: 'Bu video DRM şifrelemesi ile korunduğu için doğrudan indirilemiyor.',
    });
    return;
  }

  // Verify referenced playlist/segment URLs in manifest are public HTTP/HTTPS (prevent SSRF via m3u8)
  const lines = playlistText.split(/\r?\n/).slice(0, 120);
  const checkedHosts = new Set<string>();
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    try {
      const resolved = new URL(line, hlsUrl);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
        res.status(403).json({ error: 'HLS akışında güvenli olmayan adres tespit edildi.' });
        return;
      }
      if (!checkedHosts.has(resolved.hostname)) {
        const ok = await validatePublicHttpUrl(resolved.toString());
        if (!ok) {
          res.status(403).json({ error: 'HLS akışında erişime kapalı adres tespit edildi.' });
          return;
        }
        checkedHosts.add(resolved.hostname);
        if (checkedHosts.size >= 5) break;
      }
    } catch {
      res.status(400).json({ error: 'Geçersiz HLS akış adresi.' });
      return;
    }
  }

  const tmpFile = path.join(os.tmpdir(), `meydan-hls-${crypto.randomUUID()}.mp4`);
  const isFmp4 = playlistText.includes('#EXT-X-MAP') || hlsUrl.includes('sf=fmp4');
  try {
    try {
      await runFfmpegHlsMux(hlsUrl, tmpFile, !isFmp4);
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : '';
      if (/SAMPLE-AES|drm|encryption/i.test(msg)) {
        res.status(415).json({
          error: 'Bu video DRM şifrelemesi ile korunduğu için doğrudan indirilemiyor.',
        });
        return;
      }
      if (!isFmp4 && /aac_adtstoasc|bitstream|Error initializing output stream/i.test(msg)) {
        await runFfmpegHlsMux(hlsUrl, tmpFile, false);
      } else {
        throw firstErr;
      }
    }

    const stat = await fs.promises.stat(tmpFile);
    const cleanBase = (preferredName || 'video')
      .replace(/[\r\n\0<>:"/\\|?*]/g, '_')
      .trim()
      .slice(0, 120);
    const finalName = cleanBase.toLowerCase().endsWith('.mp4') ? cleanBase : `${cleanBase || 'video'}.mp4`;

    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(finalName)}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    res.setHeader('Content-Length', String(stat.size));

    await new Promise<void>((resolve, reject) => {
      const stream = fs.createReadStream(tmpFile);
      stream.on('error', reject);
      res.on('close', resolve);
      stream.on('end', resolve);
      stream.pipe(res);
    });
  } finally {
    await fs.promises.unlink(tmpFile).catch(() => undefined);
  }
}

export async function proxySafeMediaDownload(
  rawUrl: string,
  preferredName: string | undefined,
  res: ExpressResponse
): Promise<void> {
  const initialParsed = await validatePublicHttpUrl(rawUrl);
  if (!initialParsed) {
    res.status(400).json({ error: 'Geçersiz veya erişime kapalı bağlantı.' });
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);

  try {
    const fetchResult = await fetchPublicUrlWithRedirects(initialParsed.toString(), controller.signal);
    if ('errorStatus' in fetchResult) {
      res.status(fetchResult.errorStatus).json({ error: fetchResult.errorMessage });
      return;
    }

    let { response, finalUrl } = fetchResult;
    if (!response.ok || !response.body) {
      res.status(502).json({
        error: `Uzak sunucu indirmeye izin vermedi (HTTP ${response.status}).`,
      });
      return;
    }

    let contentType = (response.headers.get('content-type') || 'application/octet-stream').toLowerCase();
    let contentDisposition = response.headers.get('content-disposition');
    const isHtml =
      contentType.includes('text/html') || contentType.includes('application/xhtml+xml');

    // If the link is an HTML web page (without attachment header), attempt 1 safe resolution to its embedded media/file link
    if (
      isHtml &&
      !(contentDisposition && contentDisposition.toLowerCase().includes('attachment'))
    ) {
      const html = await fetchTextCapped(response, MAX_HTML_BYTES);
      const parsedFinal = new URL(finalUrl);
      const ytId = extractYouTubeVideoId(parsedFinal);
      const extracted = parseMetadataFromHtml(html, finalUrl);

      let targetMediaUrl = extracted.mediaUrl;
      if (
        !targetMediaUrl &&
        parsedFinal.hostname.includes('vimeo.com')
      ) {
        const vimeoId = parsedFinal.pathname.match(/\/(?:video\/)?(\d{5,14})/)?.[1];
        if (vimeoId) {
          targetMediaUrl = await extractVimeoMediaUrl(vimeoId, controller.signal);
        }
      }

      if (targetMediaUrl && targetMediaUrl !== finalUrl) {
        const resolvedResult = await fetchPublicUrlWithRedirects(targetMediaUrl, controller.signal);
        if (!('errorStatus' in resolvedResult) && resolvedResult.response.ok && resolvedResult.response.body) {
          response = resolvedResult.response;
          finalUrl = resolvedResult.finalUrl;
          contentType = (
            response.headers.get('content-type') || 'application/octet-stream'
          ).toLowerCase();
          contentDisposition = response.headers.get('content-disposition');
        } else {
          res.status(415).json({
            error: 'Sayfadaki medya dosyası uzak sunucu tarafından indirilemedi.',
          });
          return;
        }
      } else {
        res.status(415).json({
          error: ytId
            ? 'YouTube telif/bot koruması nedeniyle sunucudan doğrudan video dosyası indirmeye izin vermiyor. Kapak görselini indirebilir veya videoyu tarayıcıda açabilirsiniz.'
            : 'Bu web sayfasında doğrudan indirilebilir bir video veya dosya akışı bulunamadı.',
        });
        return;
      }
    }

    const finalContentType = (
      response.headers.get('content-type') || 'application/octet-stream'
    ).toLowerCase();
    const isHlsStream =
      finalContentType.includes('mpegurl') ||
      new URL(finalUrl).pathname.toLowerCase().endsWith('.m3u8');

    if (isHlsStream) {
      const playlistText = await fetchTextCapped(response, 512 * 1024);
      clearTimeout(timeout);
      await streamHlsAsMp4(finalUrl, playlistText, preferredName, res);
      return;
    }

    if (
      finalContentType.includes('text/html') ||
      finalContentType.includes('application/xhtml+xml') ||
      finalContentType.includes('image/svg+xml') ||
      finalContentType.includes('javascript')
    ) {
      await response.body?.cancel().catch(() => undefined);
      res.status(415).json({
        error: 'Bu bağlantı doğrudan indirilebilir bir dosya yerine web içeriği döndürüyor.',
      });
      return;
    }

    const contentLength = Number(response.headers.get('content-length') || 0);
    if (contentLength > MAX_DOWNLOAD_BYTES) {
      await response.body?.cancel().catch(() => undefined);
      res.status(413).json({ error: 'Uzak dosya indirme sınırını (250 MB) aşıyor.' });
      return;
    }

    const finalParsed = new URL(finalUrl);
    const filename = inferDownloadFilename(
      finalParsed,
      finalContentType,
      contentDisposition,
      preferredName
    );
    const encodedName = encodeURIComponent(filename);

    res.setHeader('Content-Type', finalContentType.split(';')[0].trim() || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodedName}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    if (contentLength > 0) {
      res.setHeader('Content-Length', String(contentLength));
    }

    if (!response.body) {
      res.status(502).json({ error: 'Medya akışı alınamadı.' });
      return;
    }

    const reader = response.body.getReader();
    let streamed = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      streamed += value.byteLength;
      if (streamed > MAX_DOWNLOAD_BYTES) {
        await reader.cancel().catch(() => undefined);
        if (!res.headersSent) {
          res.status(413).json({ error: 'Dosya indirme boyutu sınırı aşıldı.' });
        } else {
          res.end();
        }
        return;
      }
      if (!res.write(Buffer.from(value))) {
        await new Promise<void>((resolve) => res.once('drain', resolve));
      }
    }
    res.end();
  } catch {
    if (!res.headersSent) {
      res.status(502).json({ error: 'Medya indirme isteği zaman aşımına uğradı veya başarısız oldu.' });
    } else {
      res.end();
    }
  } finally {
    clearTimeout(timeout);
  }
}

