export enum AppPhase {
  UPLOAD = 'UPLOAD',
  ANALYSIS = 'ANALYSIS',
  GENERATING_BASE = 'GENERATING_BASE',
  EDITOR = 'EDITOR',
}

export interface AnalysisResult {
  description: string;
  gender?: string;
  build?: string;
}

export interface WardrobeLayer {
  id: string;
  name: string;
  description: string;
  referenceImage: string | null; // Base64
}

export interface WardrobeConfig {
  headwear: WardrobeLayer;
  topInner: WardrobeLayer;
  outerwear: WardrobeLayer;
  bottoms: WardrobeLayer;
  footwear: WardrobeLayer;
  accessories: WardrobeLayer; // Added accessories
}

export interface MannequinState {
  originalImage: string | null; // Base64
  analysis: AnalysisResult | null;
  baseMannequinUrl: string | null; // Base64 of the generated bodysuit image
  currentOutfitUrl: string | null; // Base64 of the currently edited image
  wardrobe: WardrobeConfig;
}

export interface LoadingState {
  isLoading: boolean;
  message: string;
}

export enum ClothingSource {
  TEXT = 'TEXT',
  IMAGE = 'IMAGE'
}