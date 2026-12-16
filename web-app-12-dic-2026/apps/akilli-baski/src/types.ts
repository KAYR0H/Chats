export type TabType = 'photos' | 'pdf';

export interface EditablePage {
  id: string;
  sourceType: 'pdf' | 'photo';
  originalPageNumber: number; // 1-indexed original page
  sourceIndex: number; // index in source array
  rotation: number; // 0, 90, 180, 270 degrees
  thumbnailUrl: string;
  width: number;
  height: number;
  selected?: boolean;
  photoFile?: File;
  name?: string;
}

export interface PhotoItem {
  id: string;
  file: File;
  previewUrl: string;
  name: string;
  sizeBytes: number;
  width: number;
  height: number;
  rotation?: number;
}

export type PaperSize = 'A4' | 'A5' | '10x15';
export type FitMode = 'fit' | 'fill';
export type PageOrientation = 'portrait' | 'landscape' | 'auto';

export interface PhotoSettings {
  paperSize: PaperSize;
  fitMode: FitMode;
  orientation: PageOrientation;
  marginMm: number; // 0, 5, 10
}

export interface PrintSettings {
  reverseOdd: boolean; // default: true (21, 19, 17... 1)
  reverseEven: boolean; // default: true (22, 20, 18... 2)
  addBlankIfOdd: boolean; // add blank page to even pages if total page count is odd
}

export interface PdfDocumentSource {
  file: File;
  name: string;
  sizeBytes: number;
  pageCount: number;
  editablePages: EditablePage[];
  initialPages: EditablePage[]; // for "Durumu Sıfırla"
  rawBytes: Uint8Array;
}

export interface GeneratedPdfResult {
  blob: Blob;
  url: string;
  filename: string;
  pageCount: number;
  sizeBytes: number;
  pageSequence: number[]; // page numbers in order of appearance
  thumbnailUrl?: string;
}

export interface SplitResult {
  oddPdf: GeneratedPdfResult;
  evenPdf: GeneratedPdfResult;
  fullPdf: GeneratedPdfResult;
  zipBlob?: Blob;
  zipUrl?: string;
  zipFilename?: string;
  totalOriginalPages: number;
  isOddTotal: boolean;
  addedBlankPage: boolean;
}

export interface ProgressState {
  isProcessing: boolean;
  stepMessage: string;
  percent: number;
  current: number;
  total: number;
}
