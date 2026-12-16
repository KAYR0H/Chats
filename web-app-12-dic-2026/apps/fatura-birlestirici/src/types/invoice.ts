export type MergeMode =
  | 'auto'
  | 'move_p2_footer'
  | 'fit_all_a4'
  | 'optimize_gaps'
  | 'manual';

export type Orientation = 'portrait' | 'landscape';

export type SemanticRole =
  | 'header'
  | 'body'
  | 'footer'
  | 'overflow'
  | 'custom';

export interface CropBoxPt {
  left: number;
  bottom: number;
  right: number;
  top: number;
}

export interface RectPt {
  x: number;
  yTop: number;
  width: number;
  height: number;
}

export interface ContentBand {
  id: string;
  sourcePageIndex: number;
  label: string;
  semanticRole: SemanticRole;
  cropBoxPt: CropBoxPt;
  sourceWidthPt: number;
  sourceHeightPt: number;
  previewCropCss: {
    xPct: number;
    yPct: number;
    wPct: number;
    hPct: number;
  };
  gapAbovePt: number;
}

export interface SourcePageData {
  pageIndex: number;
  sourceDocId: string;
  widthPt: number;
  heightPt: number;
  renderScale: number;
  canvas: HTMLCanvasElement;
  thumbnailUrl: string;
  inkBoundsPt: CropBoxPt | null;
  bands: ContentBand[];
  emptyPocketsPt: RectPt[];
  textPreview: string;
}

export interface SourceDocumentData {
  id: string;
  name: string;
  kind: 'pdf' | 'image';
  bytes: Uint8Array;
  pageCount: number;
}

export interface PlacedBlock {
  id: string;
  bandId: string;
  sourcePageIndex: number;
  label: string;
  semanticRole: SemanticRole;
  cropBoxPt: CropBoxPt;
  sourceWidthPt: number;
  sourceHeightPt: number;
  xPt: number;
  yTopPt: number;
  scale: number;
  visible: boolean;
  movedFromOverflow: boolean;
}

export interface LayoutSettings {
  mode: MergeMode;
  orientation: Orientation;
  marginMm: number;
  globalScale: number;
  compactGaps: boolean;
  proportionalShrink: boolean;
  blockGapPt: number;
}

export interface LayoutWarning {
  severity: 'warning' | 'error';
  message: string;
  suggestion?: string;
  suggestedOrientation?: Orientation;
}

export interface LayoutResult {
  blocks: PlacedBlock[];
  effectiveScale: number;
  pageWidthPt: number;
  pageHeightPt: number;
  warning: LayoutWarning | null;
  hasOverlap: boolean;
  clippedCount: number;
  spaceSavedPt: number;
  strategySummary: string;
}

export interface AiRegionAnnotation {
  blockId: string;
  semanticLabel: string;
  importance: 'kritik' | 'standart' | 'alt_bilgi';
}
