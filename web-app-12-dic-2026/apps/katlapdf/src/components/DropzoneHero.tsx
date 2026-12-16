import React, { useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  FileUp,
  Layers,
  Lightbulb,
  Printer,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

interface DropzoneHeroProps {
  onFileSelected: (file: File) => void;
  onGenerateSample: () => void;
  isLoading: boolean;
  error: string | null;
}

interface ExampleSheetData {
  sheetNumber: number;
  frontLeft: number;
  frontRight: number;
  backLeft: number;
  backRight: number;
}

const EXAMPLE_SHEETS: ExampleSheetData[] = [
  { sheetNumber: 1, frontLeft: 12, frontRight: 1, backLeft: 2, backRight: 11 },
  { sheetNumber: 2, frontLeft: 10, frontRight: 3, backLeft: 4, backRight: 9 },
  { sheetNumber: 3, frontLeft: 8, frontRight: 5, backLeft: 6, backRight: 7 },
];

interface OpenBookSvgProps {
  leftNum: number;
  rightNum: number;
  showSideLabels?: boolean;
  className?: string;
}

const BookLogoSubtle: React.FC = () => (
  <div
    aria-hidden="true"
    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#8AB4F8]/20 bg-[#8AB4F8]/10 text-[#8AB4F8] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
  >
    <BookOpen className="h-4 w-4" />
  </div>
);

const LightbulbLogoSubtle: React.FC = () => (
  <div
    aria-hidden="true"
    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.04] text-[#8AB4F8] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
  >
    <Lightbulb className="h-3.5 w-3.5" />
  </div>
);

const ShieldCheckLogoSubtle: React.FC = () => (
  <div
    aria-hidden="true"
    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.04] text-[#8AB4F8] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
  >
    <ShieldCheck className="h-3.5 w-3.5" />
  </div>
);

const ConnectorArrowSubtle: React.FC = () => (
  <div className="flex justify-center py-0.5" aria-hidden="true">
    <ChevronDown className="h-3.5 w-3.5 text-[#8AB4F8]/70" />
  </div>
);

const HalfOpenBookSvg: React.FC = () => (
  <svg viewBox="0 0 200 112" className="h-auto w-[134px]" aria-hidden="true">
    <defs>
      <linearGradient id="halfOpenLeftFace" x1="0" y1="0" x2="1" y2="0.2">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="68%" stopColor="#F1F5F9" />
        <stop offset="100%" stopColor="#DBEAFE" />
      </linearGradient>
      <linearGradient id="halfOpenRightFace" x1="0" y1="0.2" x2="1" y2="0">
        <stop offset="0%" stopColor="#CBD5E1" />
        <stop offset="45%" stopColor="#E2E8F0" />
        <stop offset="100%" stopColor="#F8FAFC" />
      </linearGradient>
      <linearGradient id="halfOpenSpine" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#CBD5E1" />
        <stop offset="45%" stopColor="#F8FAFC" />
        <stop offset="100%" stopColor="#94A3B8" />
      </linearGradient>
      <linearGradient id="topPagesLeft" x1="0" y1="0" x2="1" y2="0.3">
        <stop offset="0%" stopColor="#F8FAFC" />
        <stop offset="65%" stopColor="#E2E8F0" />
        <stop offset="100%" stopColor="#94A3B8" />
      </linearGradient>
      <linearGradient id="topPagesRight" x1="0" y1="0.3" x2="1" y2="0">
        <stop offset="0%" stopColor="#94A3B8" />
        <stop offset="40%" stopColor="#CBD5E1" />
        <stop offset="100%" stopColor="#F1F5F9" />
      </linearGradient>
      <filter id="halfOpenShadow" x="-14%" y="-12%" width="128%" height="132%">
        <feDropShadow dx="0" dy="7" stdDeviation="5" floodColor="#020617" floodOpacity="0.55" />
      </filter>
    </defs>

    <g filter="url(#halfOpenShadow)">
      {/* Curved inner pages peeking out along the top edge (left & right wings) */}
      <path
        d="M40 17 Q72 6 103 21 L103 27 L39 20 Z"
        fill="url(#topPagesLeft)"
        stroke="#CBD5E1"
        strokeWidth="0.6"
      />
      <path
        d="M44 16 Q72 9 102 22"
        fill="none"
        stroke="#94A3B8"
        strokeOpacity="0.55"
        strokeWidth="0.6"
      />
      <path
        d="M103 21 Q133 5 161 17 L161 21 L103 27 Z"
        fill="url(#topPagesRight)"
        stroke="#CBD5E1"
        strokeWidth="0.6"
      />
      <path
        d="M104 22 Q132 9 158 16"
        fill="none"
        stroke="#64748B"
        strokeOpacity="0.5"
        strokeWidth="0.6"
      />

      {/* Subtle bottom edge thickness */}
      <path
        d="M32 87 L103 98 L107 98 L166 85 L166 88.5 L107 101.5 L103 101.5 L32 90.5 Z"
        fill="#64748B"
      />

      {/* Left outward cover (12 Sol) */}
      <path
        d="M37 17 L101 25 L103 98 L32 87 Z"
        fill="url(#halfOpenLeftFace)"
        stroke="#E2E8F0"
        strokeWidth="0.9"
      />

      {/* Right outward cover (1 Sağ) */}
      <path
        d="M105 25 L164 17 L166 85 L107 98 Z"
        fill="url(#halfOpenRightFace)"
        stroke="#CBD5E1"
        strokeWidth="0.9"
      />

      {/* Rounded 3D spine ridge */}
      <path
        d="M101 25 L105 25 L107 98 L103 98 Z"
        fill="url(#halfOpenSpine)"
      />

      {/* Center fold dashed seam */}
      <line
        x1="103"
        y1="26"
        x2="105"
        y2="97"
        stroke="#475569"
        strokeWidth="1.3"
        strokeDasharray="4 3"
      />
    </g>

    {/* Left cover label: 12 (Son Sayfa) */}
    <g transform="translate(68, 56) skewY(7.5)">
      <text
        x="0"
        y="-1"
        textAnchor="middle"
        fill="#0F172A"
        fontSize="23"
        fontWeight="700"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        12
      </text>
      <text
        x="0"
        y="13"
        textAnchor="middle"
        fill="#475569"
        fontSize="8.5"
        fontWeight="500"
        fontFamily="DM Sans, sans-serif"
      >
        (Son Sayfa)
      </text>
    </g>

    {/* Right cover label: 1 (İlk Sayfa) */}
    <g transform="translate(136, 55) skewY(-8.5) scale(0.92, 1)">
      <text
        x="0"
        y="-1"
        textAnchor="middle"
        fill="#0F172A"
        fontSize="23"
        fontWeight="700"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        1
      </text>
      <text
        x="0"
        y="13"
        textAnchor="middle"
        fill="#475569"
        fontSize="8.5"
        fontWeight="500"
        fontFamily="DM Sans, sans-serif"
      >
        (İlk Sayfa)
      </text>
    </g>
  </svg>
);

const OpenBookSvg: React.FC<OpenBookSvgProps> = ({
  leftNum,
  rightNum,
  showSideLabels = false,
  className = 'w-full h-auto',
}) => {
  const uid = `${leftNum}-${rightNum}-${showSideLabels ? 'lg' : 'sm'}`;
  return (
    <svg viewBox="0 0 200 104" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`leftPage-${uid}`} x1="0" y1="0" x2="1" y2="0.12">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="72%" stopColor="#EFF6FF" />
          <stop offset="93%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#94A3B8" />
        </linearGradient>
        <linearGradient id={`rightPage-${uid}`} x1="0" y1="0.12" x2="1" y2="0">
          <stop offset="0%" stopColor="#94A3B8" />
          <stop offset="7%" stopColor="#CBD5E1" />
          <stop offset="28%" stopColor="#F1F5F9" />
          <stop offset="100%" stopColor="#FFFFFF" />
        </linearGradient>
        <linearGradient id={`pageEdge-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#64748B" />
          <stop offset="50%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#64748B" />
        </linearGradient>
        <filter id={`sheetShadow-${uid}`} x="-12%" y="-12%" width="124%" height="134%">
          <feDropShadow dx="0" dy="6" stdDeviation="4.5" floodColor="#020617" floodOpacity="0.52" />
        </filter>
      </defs>

      <g filter={`url(#sheetShadow-${uid})`}>
        {/* Bottom paper thickness stack */}
        <path
          d="M14 82 Q58 88 100 84 Q142 88 186 82 L188 88 Q142 94 100 90 Q58 94 12 88 Z"
          fill={`url(#pageEdge-${uid})`}
        />
        {/* Left page with subtle natural open-book curvature */}
        <path
          d="M24 14 Q62 12 100 18 L100 84 Q58 88 14 82 Z"
          fill={`url(#leftPage-${uid})`}
          stroke="#CBD5E1"
          strokeWidth="0.9"
        />
        {/* Right page with subtle natural open-book curvature */}
        <path
          d="M100 18 Q138 12 176 14 L186 82 Q142 88 100 84 Z"
          fill={`url(#rightPage-${uid})`}
          stroke="#E2E8F0"
          strokeWidth="0.9"
        />
        {/* Center spine depth highlight & dashed fold seam */}
        <line
          x1="100"
          y1="20"
          x2="100"
          y2="82"
          stroke="#475569"
          strokeWidth="1.4"
          strokeDasharray="4 3"
        />
      </g>

      {/* Left page number */}
      <text
        x="58"
        y={showSideLabels ? 51 : 57}
        textAnchor="middle"
        fill="#0F172A"
        fontSize={showSideLabels ? 22 : 24}
        fontWeight="700"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        {leftNum}
      </text>
      {showSideLabels && (
        <text
          x="58"
          y="67"
          textAnchor="middle"
          fill="#475569"
          fontSize="11"
          fontWeight="500"
          fontFamily="DM Sans, sans-serif"
        >
          (Sol)
        </text>
      )}

      {/* Right page number */}
      <text
        x="142"
        y={showSideLabels ? 51 : 57}
        textAnchor="middle"
        fill="#0F172A"
        fontSize={showSideLabels ? 22 : 24}
        fontWeight="700"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        {rightNum}
      </text>
      {showSideLabels && (
        <text
          x="142"
          y="67"
          textAnchor="middle"
          fill="#475569"
          fontSize="11"
          fontWeight="500"
          fontFamily="DM Sans, sans-serif"
        >
          (Sağ)
        </text>
      )}
    </svg>
  );
};

const FoldingPagesSvg: React.FC = () => (
  <svg viewBox="0 0 210 108" className="h-[66px] w-auto" aria-hidden="true">
    <defs>
      <linearGradient id="foldSheetFront" x1="0.1" y1="1" x2="0.9" y2="0">
        <stop offset="0%" stopColor="#94A3B8" />
        <stop offset="28%" stopColor="#E2E8F0" />
        <stop offset="68%" stopColor="#F8FAFC" />
        <stop offset="100%" stopColor="#FFFFFF" />
      </linearGradient>
      <linearGradient id="foldSheetMid" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0%" stopColor="#64748B" />
        <stop offset="55%" stopColor="#CBD5E1" />
        <stop offset="100%" stopColor="#F1F5F9" />
      </linearGradient>
      <linearGradient id="foldArrowBlue" x1="0" y1="0" x2="1" y2="0.3">
        <stop offset="0%" stopColor="#2563EB" />
        <stop offset="55%" stopColor="#60A5FA" />
        <stop offset="100%" stopColor="#DBEAFE" />
      </linearGradient>
      <filter id="foldDrop" x="-15%" y="-15%" width="135%" height="135%">
        <feDropShadow dx="0" dy="6" stdDeviation="4.5" floodColor="#020617" floodOpacity="0.52" />
      </filter>
    </defs>

    <g filter="url(#foldDrop)">
      {/* Bottom fanned sheet 3 */}
      <path
        d="M60 66 L92 96 L154 76 L138 62 Z"
        fill="#64748B"
        stroke="#475569"
        strokeWidth="0.6"
      />
      {/* Fanned sheet 2 */}
      <path
        d="M59 64 L92 95 L155 68 L135 52 Z"
        fill="#94A3B8"
        stroke="#64748B"
        strokeWidth="0.7"
      />
      {/* Fanned sheet 1 */}
      <path
        d="M58 63 L92 94 L152 56 Q134 38 112 30 Z"
        fill="url(#foldSheetMid)"
        stroke="#CBD5E1"
        strokeWidth="0.8"
      />
      {/* Main front curved folding sheet */}
      <path
        d="M56 62 Q77 38 89 10 Q114 32 125 52 Q123 73 92 95 Z"
        fill="url(#foldSheetFront)"
        stroke="#F8FAFC"
        strokeWidth="0.9"
      />
    </g>

    {/* Left outer 3D curved arrow */}
    <path
      d="M14 54 Q30 37 50 40"
      fill="none"
      stroke="#1E3A8A"
      strokeWidth="4.6"
      strokeLinecap="round"
      transform="translate(0, 1.4)"
    />
    <path
      d="M14 54 Q30 37 50 40"
      fill="none"
      stroke="url(#foldArrowBlue)"
      strokeWidth="4"
      strokeLinecap="round"
    />
    <path d="M46 33 L59 41 L44 47 Z" fill="#BFDBFE" />

    {/* Front-left sweeping 3D fold arrow */}
    <path
      d="M54 70 Q72 48 96 47"
      fill="none"
      stroke="#1E3A8A"
      strokeWidth="4.6"
      strokeLinecap="round"
      transform="translate(0, 1.4)"
    />
    <path
      d="M54 70 Q72 48 96 47"
      fill="none"
      stroke="url(#foldArrowBlue)"
      strokeWidth="4"
      strokeLinecap="round"
    />
    <path d="M92 40 L105 47 L92 54 Z" fill="#BFDBFE" />

    {/* Right upper 3D curved arrow */}
    <path
      d="M188 38 Q166 22 140 27"
      fill="none"
      stroke="#1E3A8A"
      strokeWidth="4.6"
      strokeLinecap="round"
      transform="translate(0, 1.4)"
    />
    <path
      d="M188 38 Q166 22 140 27"
      fill="none"
      stroke="url(#foldArrowBlue)"
      strokeWidth="4"
      strokeLinecap="round"
    />
    <path d="M144 20 L130 29 L146 34 Z" fill="#BFDBFE" />
  </svg>
);

const StapledBookletSvg: React.FC = () => (
  <svg viewBox="0 0 196 108" className="h-[64px] w-auto" aria-hidden="true">
    <defs>
      <linearGradient id="bookCoverBg" x1="0" y1="0" x2="0.85" y2="1">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="68%" stopColor="#EFF6FF" />
        <stop offset="100%" stopColor="#DBEAFE" />
      </linearGradient>
      <linearGradient id="bookWave" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.7" />
        <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.5" />
      </linearGradient>
      <linearGradient id="spineGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#475569" />
        <stop offset="38%" stopColor="#E2E8F0" />
        <stop offset="78%" stopColor="#94A3B8" />
        <stop offset="100%" stopColor="#CBD5E1" />
      </linearGradient>
      <linearGradient id="stapleMetal" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#475569" />
        <stop offset="50%" stopColor="#F8FAFC" />
        <stop offset="100%" stopColor="#64748B" />
      </linearGradient>
      <filter id="bookShadow" x="-15%" y="-10%" width="130%" height="130%">
        <feDropShadow dx="0" dy="7" stdDeviation="5" floodColor="#020617" floodOpacity="0.54" />
      </filter>
    </defs>

    <g filter="url(#bookShadow)">
      {/* Inner pages fanning out behind cover */}
      <path d="M52 16 L128 8 L138 14 L60 22 Z" fill="#CBD5E1" />
      <path d="M126 10 L138 14 L138 78 L126 74 Z" fill="#94A3B8" />
      <path d="M122 12 L132 16 L132 80 L122 76 Z" fill="#E2E8F0" />

      {/* Cylindrical 3D spine */}
      <path
        d="M42 24 C42 18 48 14 54 14 L58 88 C50 90 42 86 42 80 Z"
        fill="url(#spineGrad)"
      />

      {/* Front cover */}
      <path
        d="M54 14 L126 16 L126 86 L56 88 Z"
        fill="url(#bookCoverBg)"
        stroke="#E2E8F0"
        strokeWidth="1"
      />

      {/* Soft wave accent at bottom of cover */}
      <path
        d="M56 72 Q88 64 126 74 L126 86 L56 88 Z"
        fill="url(#bookWave)"
      />

      {/* Two beveled 3D metallic staples on the spine */}
      <rect
        x="44.5"
        y="30"
        width="5.5"
        height="13.5"
        rx="2.2"
        fill="#0F172A"
        fillOpacity="0.45"
        transform="translate(0.7, 0.8)"
      />
      <rect
        x="44.5"
        y="30"
        width="5.5"
        height="13.5"
        rx="2.2"
        fill="url(#stapleMetal)"
        stroke="#F1F5F9"
        strokeWidth="0.7"
      />
      <rect
        x="44.5"
        y="60"
        width="5.5"
        height="13.5"
        rx="2.2"
        fill="#0F172A"
        fillOpacity="0.45"
        transform="translate(0.7, 0.8)"
      />
      <rect
        x="44.5"
        y="60"
        width="5.5"
        height="13.5"
        rx="2.2"
        fill="url(#stapleMetal)"
        stroke="#F1F5F9"
        strokeWidth="0.7"
      />
    </g>

    {/* Cover typography */}
    <text
      x="91"
      y="48"
      textAnchor="middle"
      fill="#0F172A"
      fontSize="21"
      fontWeight="700"
      fontFamily="Plus Jakarta Sans, sans-serif"
    >
      1
    </text>
    <text
      x="91"
      y="63"
      textAnchor="middle"
      fill="#475569"
      fontSize="10.5"
      fontWeight="500"
      fontFamily="DM Sans, sans-serif"
    >
      (Kapak)
    </text>

    {/* Crisp 3D finish burst strokes */}
    <line
      x1="148"
      y1="28"
      x2="162"
      y2="18"
      stroke="#93C5FD"
      strokeWidth="3"
      strokeLinecap="round"
    />
    <line
      x1="152"
      y1="44"
      x2="168"
      y2="42"
      stroke="#93C5FD"
      strokeWidth="3"
      strokeLinecap="round"
    />
    <line
      x1="148"
      y1="58"
      x2="161"
      y2="67"
      stroke="#93C5FD"
      strokeWidth="3"
      strokeLinecap="round"
    />
  </svg>
);

export const DropzoneHero: React.FC<DropzoneHeroProps> = ({
  onFileSelected,
  onGenerateSample,
  isLoading,
  error,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file);
    }
    e.target.value = '';
  };

  return (
    <div className="mx-auto w-full max-w-[1220px] px-4 py-8 sm:px-6 lg:py-12">
      <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-12 lg:gap-8">
        {/* Left column: Headline + Dropzone */}
        <div className="flex flex-col gap-6 lg:sticky lg:top-24 lg:col-span-5">
          <div className="space-y-3.5">
            <h1
              className="font-display text-3xl font-semibold tracking-tight text-[#F1F5FB] sm:text-4xl lg:text-[40px] lg:leading-[1.14]"
              style={{ textWrap: 'balance' }}
            >
              PDF belgelerinizi zımbalı kitapçığa dönüştürün
            </h1>
            <p className="text-[15px] leading-relaxed text-[#9AA6BD]">
              Yüklediğiniz PDF dosyası doğrudan tarayıcınızda yeniden sıralanır, eksik sayfalar
              4&apos;ün katına tamamlanır ve A4 yatay kağıda 2-up kitapçık düzeninde yerleştirilir.
            </p>
          </div>

          {/* Drag and drop zone */}
          <div
            role="button"
            tabIndex={0}
            aria-label="PDF dosyası yükle"
            onClick={() => !isLoading && fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !isLoading) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`group relative flex min-h-[245px] cursor-pointer flex-col items-center justify-center rounded-3xl border p-6 text-center transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8AB4F8] sm:p-8 ${
              isDragging
                ? 'border-[#8AB4F8] bg-[#8AB4F8]/10 shadow-[0_0_0_4px_rgba(138,180,248,0.12)]'
                : 'm3-glass border-white/[0.1] hover:border-[#8AB4F8]/50 hover:bg-white/[0.05]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={handleInputChange}
              className="hidden"
            />

            <div
              className={`mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border transition-transform duration-200 ${
                isDragging
                  ? 'scale-105 border-[#8AB4F8]/50 bg-[#8AB4F8]/20 text-[#AECBFA]'
                  : 'border-white/[0.1] bg-white/[0.05] text-[#8AB4F8] group-hover:scale-105'
              }`}
            >
              <FileUp className="h-6 w-6" />
            </div>

            <p className="font-display text-base font-medium text-[#F1F5FB] sm:text-lg">
              {isLoading ? 'PDF analiz ediliyor...' : 'PDF dosyasını buraya sürükleyip bırakın'}
            </p>
            <p className="mt-1 text-xs text-[#9AA6BD] sm:text-sm">
              veya cihazınızdan seçmek için tıklayın
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              <button
                type="button"
                disabled={isLoading}
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-[#8AB4F8] px-5 py-2 text-xs font-semibold text-[#061326] transition-colors duration-150 hover:bg-[#AECBFA] disabled:opacity-50 whitespace-nowrap shrink-0 sm:px-6 sm:text-sm"
              >
                PDF Dosyası Seç
              </button>

              <button
                type="button"
                disabled={isLoading}
                onClick={(e) => {
                  e.stopPropagation();
                  onGenerateSample();
                }}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 py-2 text-xs font-medium text-[#E6EAF2] transition-colors duration-150 hover:bg-white/[0.08] disabled:opacity-50 whitespace-nowrap shrink-0 sm:px-5 sm:text-sm"
              >
                <Sparkles className="h-4 w-4 text-[#8AB4F8]" />
                Örnek PDF (10 Sayfa)
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#9AA6BD]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#8AB4F8]" />
              Sunucusuz yerel işlem
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-[#8AB4F8]" />
              Otomatik 4&apos;ün katı
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Printer className="h-4 w-4 text-[#8AB4F8]" />
              Gerçek Boyut (%100) · Kısa Kenar
            </span>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-red-400/25 bg-red-500/10 px-4 py-3 text-sm text-red-200"
            >
              {error}
            </div>
          )}
        </div>

        {/* Right column: Clean Booklet Logic Panel */}
        <section
          aria-labelledby="booklet-logic-heading"
          className="m3-glass rounded-2xl border border-white/[0.08] p-3.5 sm:p-5 lg:col-span-7"
        >
          {/* Header */}
          <div className="pb-3">
            <div className="flex items-center gap-2.5">
              <BookLogoSubtle />
              <h2
                id="booklet-logic-heading"
                className="font-display text-base font-semibold text-[#F1F5FB] sm:text-lg"
              >
                Kitapçık Sıralama Mantığı
              </h2>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#9AA6BD]">
              A4 kağıtlarınızı kesmeden bütün olarak yazdırın, ortadan katlayıp zımbaladığınızda
              sayfalar kendiliğinden sıraya girer.
            </p>
          </div>

          {/* 3 Vertical Steps */}
          <div className="flex flex-col">
            {/* Step 1 */}
            <div className="group/step flex flex-col items-center justify-between gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3 transition-colors duration-150 hover:border-white/[0.11] sm:flex-row sm:px-3.5 sm:py-2.5">
              <div className="flex w-full items-start gap-2.5 sm:flex-1">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#8AB4F8]/35 bg-[#8AB4F8]/15 font-display text-[11px] font-semibold text-[#AECBFA] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] tabular-nums">
                  1
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-[13px] font-semibold text-[#F1F5FB] sm:text-sm">
                    A4 Kağıda Yan Yana Yazdırın
                  </h3>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#9AA6BD]">
                    Her A4 kağıdının önüne ve arkasına yan yana ikişer sayfa basılır. Sayfalar
                    zımbalandığında sıraya girecek şekilde otomatik eşleşir.
                  </p>
                </div>
              </div>

              <div className="relative flex w-[144px] shrink-0 flex-col items-center justify-center">
                <div className="transform-gpu transition-transform duration-200 group-hover/step:-translate-y-0.5">
                  <HalfOpenBookSvg />
                </div>
                <div
                  aria-hidden="true"
                  className="-mt-1 h-1.5 w-[90px] rounded-full bg-black/40 blur-[3px]"
                />
              </div>
            </div>

            <ConnectorArrowSubtle />

            {/* Step 2 */}
            <div className="group/step flex flex-col items-center justify-between gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3 transition-colors duration-150 hover:border-white/[0.11] sm:flex-row sm:px-3.5 sm:py-2.5">
              <div className="flex w-full items-start gap-2.5 sm:flex-1">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#8AB4F8]/35 bg-[#8AB4F8]/15 font-display text-[11px] font-semibold text-[#AECBFA] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] tabular-nums">
                  2
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-[13px] font-semibold text-[#F1F5FB] sm:text-sm">
                    Ortadan İkiye Katlayın
                  </h3>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#9AA6BD]">
                    Yazdırdığınız tüm A4 yapraklarını sırasıyla üst üste koyun ve tam ortadaki
                    çizgiden ikiye katlayın.
                  </p>
                </div>
              </div>

              <div className="relative flex w-[144px] shrink-0 flex-col items-center justify-center">
                <div className="transform-gpu transition-transform duration-200 group-hover/step:-translate-y-0.5">
                  <FoldingPagesSvg />
                </div>
                <div
                  aria-hidden="true"
                  className="-mt-1 h-1.5 w-[82px] rounded-full bg-black/40 blur-[3px]"
                />
              </div>
            </div>

            <ConnectorArrowSubtle />

            {/* Step 3 */}
            <div className="group/step flex flex-col items-center justify-between gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3 transition-colors duration-150 hover:border-white/[0.11] sm:flex-row sm:px-3.5 sm:py-2.5">
              <div className="flex w-full items-start gap-2.5 sm:flex-1">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#8AB4F8]/35 bg-[#8AB4F8]/15 font-display text-[11px] font-semibold text-[#AECBFA] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] tabular-nums">
                  3
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-[13px] font-semibold text-[#F1F5FB] sm:text-sm">
                    Ortadan Zımbalayın ve Bitirin
                  </h3>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#9AA6BD]">
                    Katlama çizgisinin tam üzerinden (sırtından) zımbalayarak kitapçığınızı hazır
                    hale getirin.
                  </p>
                </div>
              </div>

              <div className="relative flex w-[144px] shrink-0 flex-col items-center justify-center">
                <div className="transform-gpu transition-transform duration-200 group-hover/step:-translate-y-0.5">
                  <StapledBookletSvg />
                </div>
                <div
                  aria-hidden="true"
                  className="-mt-1 h-1.5 w-[72px] rounded-full bg-black/40 blur-[3px]"
                />
              </div>
            </div>
          </div>

          {/* 12-Page Example Container */}
          <div className="mt-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
            <div className="flex items-start gap-2.5">
              <LightbulbLogoSubtle />
              <div>
                <h3 className="font-display text-[13px] font-semibold text-[#F1F5FB]">
                  12 Sayfalık Kitapçık Örneği
                </h3>
                <p className="mt-0.5 text-[11px] text-[#9AA6BD]">
                  Her bir bütün kâğıdın (ön ve arka yüz) sayfa yerleşimi şu şekildedir:
                </p>
              </div>
            </div>

            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {EXAMPLE_SHEETS.map((sheet) => (
                <div
                  key={sheet.sheetNumber}
                  className="rounded-lg border border-white/[0.07] bg-white/[0.025] p-2"
                >
                  <p className="mb-1.5 text-center font-display text-[11px] font-semibold text-[#E6EAF2] tabular-nums">
                    {sheet.sheetNumber}. Yaprak
                  </p>

                  <div className="space-y-1">
                    {/* Front face */}
                    <div className="flex items-center justify-center gap-1.5">
                      <div>
                        <OpenBookSvg
                          leftNum={sheet.frontLeft}
                          rightNum={sheet.frontRight}
                          className="w-[88px] shrink-0 h-auto sm:w-[74px] md:w-[82px]"
                        />
                      </div>
                      <span className="w-[46px] shrink-0 text-[9.5px] font-medium text-[#9AA6BD]">
                        (Ön Yüz)
                      </span>
                    </div>

                    {/* Back face */}
                    <div className="flex items-center justify-center gap-1.5">
                      <div>
                        <OpenBookSvg
                          leftNum={sheet.backLeft}
                          rightNum={sheet.backRight}
                          className="w-[88px] shrink-0 h-auto sm:w-[74px] md:w-[82px]"
                        />
                      </div>
                      <span className="w-[46px] shrink-0 text-[9.5px] font-medium text-[#9AA6BD]">
                        (Arka Yüz)
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom Result Bar */}
          <div className="mt-2.5 flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-[11.5px] text-[#E6EAF2] sm:text-xs">
            <ShieldCheckLogoSubtle />
            <span>
              <strong className="font-semibold text-[#F1F5FB]">Sonuç:</strong> Kitapçığınız{' '}
              <span className="font-mono font-semibold text-[#8AB4F8] tabular-nums">
                1, 2, 3, 4 ...
              </span>{' '}
              şeklinde doğru sıralanır.
            </span>
          </div>
        </section>
      </div>
    </div>
  );
};
