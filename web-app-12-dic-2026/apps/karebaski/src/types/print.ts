export type Orientation = 'portrait' | 'landscape';

export type FitMode = 'cover' | 'contain';

export type FilterPreset = 'none' | 'bw' | 'warm' | 'vivid' | 'bright' | 'contrast';

export type CutMarksMode = 'none' | 'corners' | 'grid';

export type SizingMode = 'fixed-cm' | 'auto-margin';

export type GridAlign = 'center' | 'top-center' | 'top-left';

export interface PaperPreset {
  id: string;
  name: string;
  category: 'photo' | 'iso' | 'card' | 'custom';
  widthMm: number;
  heightMm: number;
  subtitle: string;
}

export interface PhotoAsset {
  id: string;
  name: string;
  src: string;
  width: number;
  height: number;
}

export interface CellConfig {
  id: string;
  photoId: string | null;
  fitMode: FitMode | 'inherit';
  zoom: number; // 1 to 3
  panX: number; // -50 to 50 (%)
  panY: number; // -50 to 50 (%)
  rotation: 0 | 90 | 180 | 270;
  flipX: boolean;
  filter: FilterPreset;
}

export interface LayoutConfig {
  paperId: string;
  customWidthMm: number;
  customHeightMm: number;
  orientation: Orientation;
  cols: number;
  rows: number;
  sizingMode: SizingMode;
  cellWidthCm: number;
  cellHeightCm: number;
  lockCellAspect: boolean;
  gridAlign: GridAlign;
  gapXMm: number;
  gapYMm: number;
  lockGap: boolean;
  marginTopMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  lockMargin: boolean;
  globalFitMode: FitMode;
  cornerRadiusMm: number;
  borderWidthMm: number;
  borderColor: string;
  paperColor: string;
  cutMarks: CutMarksMode;
}

export interface ArrangePreset {
  id: string;
  name: string;
  description: string;
  cols: number;
  rows: number;
  sizingMode?: SizingMode;
  cellWidthCm?: number;
  cellHeightCm?: number;
  gapXMm: number;
  gapYMm: number;
  marginTopMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  lockMargin?: boolean;
  lockGap?: boolean;
  orientation?: Orientation;
}

export interface SheetPage {
  id: string;
  name: string;
  cells: CellConfig[];
}
