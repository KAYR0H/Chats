import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

interface AppEntry {
  slug: string;
  category: string;
  name: string;
  description: string;
  accent: 'blue' | 'indigo' | 'emerald' | 'amber';
  iconSvg: string;
}

const APPS: AppEntry[] = [
  {
    slug: 'fatura-birlestirici',
    category: 'PDF Araçları',
    name: 'Fatura Birleştirici',
    description: 'Birleştir, boşlukları sıkıştır, tek A4 sayfasına sığdır.',
    accent: 'blue',
    iconSvg:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/></svg>',
  },
  {
    slug: 'katlapdf',
    category: 'Kitapçık',
    name: 'Katla PDF',
    description: 'Kitapçık ve A4 yatay 2-up sayfa düzenleme araçları.',
    accent: 'indigo',
    iconSvg:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
  },
  {
    slug: 'akilli-baski',
    category: 'Yazdırma',
    name: 'Baskı Matik',
    description: 'Canon G3030 vb. yazıcılar için ters tek/çift baskı yardımcısı.',
    accent: 'emerald',
    iconSvg:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
  },
  {
    slug: 'karebaski',
    category: 'Görsel Araçları',
    name: 'Kare Baskı 4×6',
    description: 'Fotoğraf kolaj, filtreler ve 300 DPI baskı çıktısı.',
    accent: 'amber',
    iconSvg:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
  },
];

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface AnalyzeBlockInput {
  id: string;
  sourcePageIndex: number;
  currentLabel: string;
}

function renderLauncherHtml(): string {
  const cards = APPS.map(
    (app) => `
      <a href="/${app.slug}/" class="tool-card accent-${app.accent}">
        <div class="tool-top">
          <div class="icon-box icon-${app.accent}">
            ${app.iconSvg}
          </div>
          <span class="arrow" aria-hidden="true">→</span>
        </div>
        <h2 class="tool-category">${app.category}</h2>
        <p class="tool-name name-${app.accent}">${app.name}</p>
        <p class="tool-desc">${app.description}</p>
      </a>`,
  ).join('\n');

  return `<!doctype html>
<html lang="tr" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Baskı Stüdyosu — Profesyonel Yazıcı ve PDF Araçları</title>
    <meta name="description" content="Kare Baskı, Katla PDF, Fatura Birleştirici ve Baskı Matik uygulamalarını tek çatı altında sunan Glassmorphism stüdyo." />
    <meta name="theme-color" content="#060911" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="Baskı Stüdyo" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="icon" type="image/svg+xml" href="/icon.svg" />
    <link rel="icon" type="image/png" sizes="192x192" href="/pwa-192x192.png" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=JetBrains+Mono:wght@500;600&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet" />
    <style>
      :root {
        color-scheme: dark;
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        background-color: #060911;
        color: #E6EAF2;
        font-family: "DM Sans", system-ui, -apple-system, sans-serif;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 24px 16px 96px;
        position: relative;
        overflow-x: hidden;
      }
      .ambient-bg {
        position: fixed;
        inset: 0;
        pointer-events: none;
        overflow: hidden;
        z-index: 0;
      }
      .glow-top {
        position: absolute;
        top: -140px;
        left: 50%;
        transform: translateX(-50%);
        width: 580px;
        height: 360px;
        border-radius: 9999px;
        background: radial-gradient(circle, rgba(59, 130, 246, 0.14) 0%, rgba(99, 102, 241, 0.06) 45%, transparent 72%);
        filter: blur(55px);
      }
      .glow-bottom-left {
        position: absolute;
        bottom: -80px;
        left: 12%;
        width: 420px;
        height: 340px;
        border-radius: 9999px;
        background: radial-gradient(circle, rgba(16, 185, 129, 0.12) 0%, transparent 70%);
        filter: blur(70px);
      }
      .glow-bottom-right {
        position: absolute;
        bottom: -80px;
        right: 12%;
        width: 420px;
        height: 340px;
        border-radius: 9999px;
        background: radial-gradient(circle, rgba(245, 158, 11, 0.08) 0%, transparent 70%);
        filter: blur(70px);
      }

      .studio-wrapper {
        position: relative;
        z-index: 10;
        width: 100%;
        max-width: 780px;
        display: flex;
        flex-direction: column;
        gap: 16px;
      }

      .glass-panel {
        border-radius: 28px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        background: linear-gradient(180deg, rgba(21, 29, 46, 0.72) 0%, rgba(12, 17, 29, 0.84) 100%);
        backdrop-filter: blur(26px);
        -webkit-backdrop-filter: blur(26px);
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.08);
        padding: 28px 24px;
      }
      @media (min-width: 640px) {
        .glass-panel {
          padding: 36px 32px;
        }
      }

      .studio-header {
        text-align: center;
        margin-bottom: 26px;
      }
      .kicker {
        display: inline-block;
        padding: 5px 14px;
        border-radius: 9999px;
        border: 1px solid rgba(148, 163, 184, 0.22);
        background: rgba(255, 255, 255, 0.04);
        font-family: "JetBrains Mono", monospace;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.09em;
        color: #CBD5E1;
        margin-bottom: 14px;
      }
      h1 {
        margin: 0 0 6px;
        font-family: "Plus Jakarta Sans", system-ui, sans-serif;
        font-size: clamp(1.65rem, 3vw, 2.1rem);
        font-weight: 700;
        letter-spacing: -0.02em;
        color: #F8FAFC;
      }
      .subtitle {
        margin: 0;
        font-size: 0.92rem;
        color: #94A3B8;
      }

      .tool-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 14px;
      }
      @media (max-width: 560px) {
        .tool-grid {
          gap: 12px;
        }
      }

      .tool-card {
        position: relative;
        display: flex;
        flex-direction: column;
        padding: 18px;
        border-radius: 20px;
        border: 1px solid rgba(255, 255, 255, 0.09);
        background: linear-gradient(160deg, rgba(255, 255, 255, 0.05) 0%, rgba(15, 23, 42, 0.55) 100%);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        color: inherit;
        text-decoration: none;
        transition: transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
      }
      .tool-card:hover {
        transform: translateY(-2px);
      }
      .accent-blue:hover {
        border-color: rgba(96, 165, 250, 0.5);
        box-shadow: 0 14px 32px rgba(37, 99, 235, 0.18), inset 0 1px 0 rgba(147, 197, 253, 0.2);
      }
      .accent-indigo:hover {
        border-color: rgba(129, 140, 248, 0.5);
        box-shadow: 0 14px 32px rgba(99, 102, 241, 0.18), inset 0 1px 0 rgba(165, 180, 252, 0.2);
      }
      .accent-emerald {
        border-color: rgba(16, 185, 129, 0.2);
        background: linear-gradient(160deg, rgba(16, 185, 129, 0.07) 0%, rgba(13, 21, 34, 0.65) 100%);
      }
      .accent-emerald:hover {
        border-color: rgba(52, 211, 153, 0.52);
        box-shadow: 0 14px 32px rgba(16, 185, 129, 0.18), inset 0 1px 0 rgba(110, 231, 183, 0.2);
      }
      .accent-amber {
        border-color: rgba(245, 158, 11, 0.22);
        background: linear-gradient(160deg, rgba(245, 158, 11, 0.07) 0%, rgba(19, 22, 34, 0.65) 100%);
      }
      .accent-amber:hover {
        border-color: rgba(251, 191, 36, 0.52);
        box-shadow: 0 14px 32px rgba(245, 158, 11, 0.16), inset 0 1px 0 rgba(253, 230, 138, 0.2);
      }

      .tool-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 14px;
      }
      .icon-box {
        width: 42px;
        height: 42px;
        border-radius: 12px;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 1px solid rgba(255, 255, 255, 0.14);
      }
      .icon-blue {
        background: rgba(59, 130, 246, 0.2);
        border-color: rgba(96, 165, 250, 0.35);
        color: #93C5FD;
      }
      .icon-indigo {
        background: rgba(99, 102, 241, 0.22);
        border-color: rgba(129, 140, 248, 0.35);
        color: #A5B4FC;
      }
      .icon-emerald {
        background: rgba(16, 185, 129, 0.2);
        border-color: rgba(52, 211, 153, 0.35);
        color: #6EE7B7;
      }
      .icon-amber {
        background: rgba(245, 158, 11, 0.2);
        border-color: rgba(251, 191, 36, 0.35);
        color: #FCD34D;
      }

      .arrow {
        font-size: 1rem;
        color: #64748B;
        transition: transform 0.18s ease, color 0.18s ease;
      }
      .tool-card:hover .arrow {
        color: #E2E8F0;
        transform: translateX(3px);
      }

      .tool-category {
        margin: 0 0 3px;
        font-family: "Plus Jakarta Sans", system-ui, sans-serif;
        font-size: 1rem;
        font-weight: 700;
        color: #F1F5F9;
      }
      .tool-name {
        margin: 0 0 8px;
        font-size: 0.78rem;
        font-weight: 600;
      }
      .name-blue { color: #60A5FA; }
      .name-indigo { color: #818CF8; }
      .name-emerald { color: #34D399; }
      .name-amber { color: #FBBF24; }

      .tool-desc {
        margin: 0;
        font-size: 0.8rem;
        line-height: 1.48;
        color: #94A3B8;
      }

      .info-strip {
        border-radius: 22px;
        border: 1px solid rgba(56, 189, 248, 0.16);
        background: linear-gradient(135deg, rgba(16, 36, 48, 0.58) 0%, rgba(13, 19, 32, 0.78) 100%);
        backdrop-filter: blur(20px);
        -webkit-backdrop-filter: blur(20px);
        padding: 16px 20px;
        display: flex;
        align-items: center;
        gap: 14px;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
      }
      .info-icon {
        width: 44px;
        height: 44px;
        border-radius: 9999px;
        background: rgba(20, 184, 166, 0.16);
        border: 1px solid rgba(45, 212, 191, 0.32);
        color: #5EEAD4;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .info-title {
        margin: 0 0 3px;
        font-family: "Plus Jakarta Sans", system-ui, sans-serif;
        font-size: 0.9rem;
        font-weight: 600;
        color: #F1F5F9;
      }
      .info-desc {
        margin: 0;
        font-size: 0.78rem;
        line-height: 1.45;
        color: #94A3B8;
      }

      .bottom-dock {
        position: fixed;
        bottom: 14px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 30;
        width: calc(100% - 24px);
        max-width: 560px;
        border-radius: 24px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(13, 19, 33, 0.84);
        backdrop-filter: blur(24px);
        -webkit-backdrop-filter: blur(24px);
        padding: 6px;
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 4px;
        box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.08);
      }
      .dock-item {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 3px;
        padding: 7px 2px;
        border-radius: 18px;
        text-decoration: none;
        color: #94A3B8;
        font-size: 10px;
        font-weight: 500;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        transition: color 0.15s ease, background 0.15s ease;
      }
      .dock-item:hover {
        color: #E2E8F0;
        background: rgba(255, 255, 255, 0.06);
      }
      .dock-item.active {
        color: #93C5FD;
        background: rgba(59, 130, 246, 0.18);
        border: 1px solid rgba(96, 165, 250, 0.35);
      }

      .install-wrap {
        margin-top: 16px;
        display: flex;
        justify-content: center;
      }
      .install-btn {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 9px 16px;
        border-radius: 12px;
        border: 1px solid rgba(96, 165, 250, 0.36);
        background: linear-gradient(135deg, rgba(59, 130, 246, 0.2) 0%, rgba(30, 58, 138, 0.28) 100%);
        color: #BFDBFE;
        font-family: "DM Sans", system-ui, sans-serif;
        font-size: 0.84rem;
        font-weight: 600;
        cursor: pointer;
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        box-shadow: 0 8px 20px rgba(15, 23, 42, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.12);
        transition: transform 0.16s ease, border-color 0.16s ease, background 0.16s ease, color 0.16s ease;
      }
      .install-btn:hover {
        transform: translateY(-1px);
        border-color: rgba(147, 197, 253, 0.6);
        background: linear-gradient(135deg, rgba(59, 130, 246, 0.3) 0%, rgba(30, 64, 175, 0.38) 100%);
        color: #EFF6FF;
      }
      .install-btn[hidden] {
        display: none;
      }

      .install-modal-backdrop {
        position: fixed;
        inset: 0;
        z-index: 60;
        background: rgba(3, 6, 12, 0.72);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
      }
      .install-modal-backdrop[hidden] {
        display: none;
      }
      .install-modal {
        width: 100%;
        max-width: 390px;
        border-radius: 22px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: linear-gradient(180deg, rgba(22, 31, 50, 0.94) 0%, rgba(11, 16, 28, 0.96) 100%);
        padding: 22px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
      }
      .install-modal-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 12px;
      }
      .install-modal-title {
        margin: 0;
        font-family: "Plus Jakarta Sans", system-ui, sans-serif;
        font-size: 1.05rem;
        font-weight: 700;
        color: #F8FAFC;
      }
      .install-modal-close {
        width: 32px;
        height: 32px;
        border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(255, 255, 255, 0.05);
        color: #CBD5E1;
        font-size: 18px;
        line-height: 1;
        cursor: pointer;
      }
      .install-steps {
        margin: 0 0 16px;
        padding-left: 18px;
        color: #CBD5E1;
        font-size: 0.86rem;
        line-height: 1.6;
      }
      .install-modal-ok {
        width: 100%;
        padding: 10px 14px;
        border-radius: 12px;
        border: 1px solid rgba(96, 165, 250, 0.4);
        background: rgba(37, 99, 235, 0.28);
        color: #EFF6FF;
        font-family: "DM Sans", system-ui, sans-serif;
        font-size: 0.88rem;
        font-weight: 600;
        cursor: pointer;
      }
    </style>
  </head>
  <body>
    <div class="ambient-bg" aria-hidden="true">
      <div class="glow-top"></div>
      <div class="glow-bottom-left"></div>
      <div class="glow-bottom-right"></div>
    </div>

    <main class="studio-wrapper">
      <section class="glass-panel">
        <header class="studio-header">
          <span class="kicker">STÜDYO PAKETİ · 4 ARAÇ</span>
          <h1>Baskı Stüdyosu</h1>
          <p class="subtitle">Profesyonel Yazıcı ve PDF Araçları</p>
          <div class="install-wrap">
            <button type="button" id="pwa-install-btn" class="install-btn" hidden>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              <span>Uygulamayı Yükle</span>
            </button>
          </div>
        </header>

        <div class="tool-grid">
          ${cards}
        </div>
      </section>

      <aside class="info-strip">
        <div class="info-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>
        </div>
        <div>
          <p class="info-title">Doğrudan Baskı &amp; Gemini AI</p>
          <p class="info-desc">Tüm PDF ve fotoğraf çıktılarınızı doğrudan yazıcıya gönderin veya Fatura modülünde yapay zekâ ile bölüm etiketleyin.</p>
        </div>
      </aside>
    </main>

    <div id="install-modal" class="install-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="install-modal-title" hidden>
      <div class="install-modal">
        <div class="install-modal-head">
          <h2 id="install-modal-title" class="install-modal-title">Uygulamayı Yükle</h2>
          <button type="button" id="install-modal-close" class="install-modal-close" aria-label="Kapat">×</button>
        </div>
        <ol id="install-modal-steps" class="install-steps"></ol>
        <button type="button" id="install-modal-ok" class="install-modal-ok">Anladım</button>
      </div>
    </div>

    <nav class="bottom-dock" aria-label="Stüdyo Gezintisi">
      <a href="/" class="dock-item active">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
        <span>Ana Sayfa</span>
      </a>
      <a href="/akilli-baski/" class="dock-item">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
        <span>Baskı Matik</span>
      </a>
      <a href="/katlapdf/" class="dock-item">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
        <span>Katla PDF</span>
      </a>
      <a href="/karebaski/" class="dock-item">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>
        <span>Kare Baskı</span>
      </a>
      <a href="/fatura-birlestirici/" class="dock-item">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
        <span>Fatura</span>
      </a>
    </nav>
    <script>
      (function () {
        if ('serviceWorker' in navigator) {
          window.addEventListener('load', function () {
            navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {});
          });
        }

        var installBtn = document.getElementById('pwa-install-btn');
        var modal = document.getElementById('install-modal');
        var modalSteps = document.getElementById('install-modal-steps');
        var closeBtn = document.getElementById('install-modal-close');
        var okBtn = document.getElementById('install-modal-ok');
        var deferredPrompt = null;

        var isStandalone =
          (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
          window.navigator.standalone === true;

        var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;

        if (!isStandalone && installBtn) {
          installBtn.hidden = false;
        }

        window.addEventListener('beforeinstallprompt', function (event) {
          event.preventDefault();
          deferredPrompt = event;
          if (!isStandalone && installBtn) {
            installBtn.hidden = false;
          }
        });

        window.addEventListener('appinstalled', function () {
          deferredPrompt = null;
          if (installBtn) installBtn.hidden = true;
          if (modal) modal.hidden = true;
        });

        function openInstructions() {
          if (!modal || !modalSteps) return;
          if (isIOS) {
            modalSteps.innerHTML =
              '<li>Safari alt çubuğundaki <strong>Paylaş</strong> simgesine dokunun.</li>' +
              '<li>Açılan menüden <strong>Ana Ekrana Ekle</strong> seçeneğini seçin.</li>' +
              '<li>Sağ üstten <strong>Ekle</strong> butonuna dokunun.</li>';
          } else {
            modalSteps.innerHTML =
              '<li>Chrome sağ üst köşedeki <strong>⋮</strong> menüsüne dokunun.</li>' +
              '<li><strong>Ana ekrana ekle</strong> veya <strong>Uygulamayı yükle</strong> seçeneğini seçin.</li>' +
              '<li>Önizleme penceresindeyseniz, sayfayı doğrudan Chrome sekmesinde açıp yükleyin.</li>';
          }
          modal.hidden = false;
        }

        if (installBtn) {
          installBtn.addEventListener('click', function () {
            if (deferredPrompt) {
              deferredPrompt.prompt();
              deferredPrompt.userChoice
                .then(function (choice) {
                  if (choice && choice.outcome === 'accepted') {
                    installBtn.hidden = true;
                  }
                  deferredPrompt = null;
                })
                .catch(function () {});
            } else {
              openInstructions();
            }
          });
        }

        if (closeBtn && modal) {
          closeBtn.addEventListener('click', function () { modal.hidden = true; });
        }
        if (okBtn && modal) {
          okBtn.addEventListener('click', function () { modal.hidden = true; });
        }
        if (modal) {
          modal.addEventListener('click', function (e) {
            if (e.target === modal) modal.hidden = true;
          });
        }
      })();
    </script>
  </body>
</html>`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  const handleAnalyzeLayout = async (req: express.Request, res: express.Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Sunucuda GEMINI_API_KEY tanımlı değil. Tüm yerel birleştirme özellikleri tarayıcıda çalışmaya devam eder.',
        });
        return;
      }

      const body = req.body as {
        pageImages?: Array<{ pageIndex: number; base64Png: string }>;
        blocks?: AnalyzeBlockInput[];
      };

      const pageImages = Array.isArray(body?.pageImages) ? body.pageImages.slice(0, 4) : [];
      const blocks = Array.isArray(body?.blocks) ? body.blocks : [];

      if (pageImages.length === 0 || blocks.length === 0) {
        res.status(400).json({ error: 'Analiz edilecek sayfa görseli bulunamadı.' });
        return;
      }

      const parts: Array<
        | { inlineData: { mimeType: string; data: string } }
        | { text: string }
      > = [];

      for (const img of pageImages) {
        const cleanBase64 = img.base64Png.replace(/^data:image\/\w+;base64,/, '');
        parts.push({
          inlineData: {
            mimeType: 'image/png',
            data: cleanBase64,
          },
        });
      }

      const blockListText = blocks
        .map(
          (b) =>
            `- id: "${b.id}", kaynakSayfa: ${b.sourcePageIndex + 1}, mevcutEtiket: "${b.currentLabel}"`,
        )
        .join('\n');

      parts.push({
        text: `Sen bir e-Arşiv / e-Fatura yerleşim analisti gibisin. Yukarıdaki fatura sayfası görsellerine bakarak aşağıdaki tespit edilmiş bloklar için kısa, net Türkçe bölüm adları ve önem derecesi belirle. Metinleri veya rakamları değiştirme, yalnızca bölümlerin ne içerdiğini adlandır.\n\nBloklar:\n${blockListText}`,
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'Faturanın tek A4 yerleşimi hakkında 1 cümlelik kısa Türkçe değerlendirme.',
              },
              annotations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    blockId: { type: Type.STRING },
                    semanticLabel: {
                      type: Type.STRING,
                      description: 'Örn: Satıcı Bilgileri ve Ürün Tablosu, Ödeme Tarihi ve İade İmza Alanı',
                    },
                    importance: {
                      type: Type.STRING,
                      description: 'kritik, standart veya alt_bilgi değerlerinden biri',
                    },
                  },
                  required: ['blockId', 'semanticLabel', 'importance'],
                },
              },
            },
            required: ['summary', 'annotations'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Bilinmeyen sunucu hatası';
      console.error('Gemini analyze-layout error:', message);
      res.status(500).json({
        error: `Yapay zekâ analizi sırasında bir hata oluştu: ${message}`,
      });
    }
  };

  app.post('/api/analyze-layout', handleAnalyzeLayout);
  app.post('/fatura-birlestirici/api/analyze-layout', handleAnalyzeLayout);

  app.use(
    express.static(path.resolve(__dirname, 'public'), {
      index: false,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.webmanifest')) {
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        } else if (filePath.endsWith(`${path.sep}sw.js`)) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    }),
  );

  const launcherHtml = renderLauncherHtml();
  app.get('/', (_req, res) => {
    res.status(200).type('html').send(launcherHtml);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');

    for (const entry of APPS) {
      const appDir = path.resolve(__dirname, 'apps', entry.slug);
      const prefix = `/${entry.slug}`;

      const vite = await createViteServer({
        configFile: path.resolve(appDir, 'vite.config.ts'),
        root: appDir,
        server: {
          middlewareMode: true,
          hmr: process.env.DISABLE_HMR !== 'true',
          watch: process.env.DISABLE_HMR === 'true' ? null : {},
        },
        appType: 'spa',
      });

      app.use((req, res, next) => {
        if (req.path === prefix) {
          const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
          res.redirect(302, `${prefix}/${qs}`);
          return;
        }
        if (req.path.startsWith(`${prefix}/`)) {
          vite.middlewares(req, res, next);
          return;
        }
        next();
      });
    }
  } else {
    for (const entry of APPS) {
      const distDir = path.resolve(__dirname, 'apps', entry.slug, 'dist');
      const prefix = `/${entry.slug}`;

      app.use((req, res, next) => {
        if (req.path === prefix) {
          const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
          res.redirect(302, `${prefix}/${qs}`);
          return;
        }
        next();
      });

      app.use(prefix, express.static(distDir));
      app.get(`${prefix}/*`, (_req, res) => {
        const indexFile = path.join(distDir, 'index.html');
        if (fs.existsSync(indexFile)) {
          res.sendFile(indexFile);
        } else {
          res.status(404).send('Build output not found.');
        }
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Web-app suite server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
