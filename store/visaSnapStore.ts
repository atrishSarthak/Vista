import { create } from 'zustand';

import type { Country, ValidationResult, VisaSnapStore } from '../types';

export const useVisaSnapStore = create<VisaSnapStore>((set) => ({
  selectedCountry: null,
  sessionId: null,
  originalImageUri: null,
  validationResult: null,
  processedImageUri: null,

  setCountry: (c: Country | null) => set({ selectedCountry: c }),
  setSession: (id: string) => set({ sessionId: id }),
  setOriginalImage: (uri: string) => set({ originalImageUri: uri }),
  setValidation: (r: ValidationResult) => set({ validationResult: r }),
  setProcessedImage: (uri: string) => set({ processedImageUri: uri }),

  reset: () =>
    set({
      selectedCountry: null,
      sessionId: null,
      originalImageUri: null,
      validationResult: null,
      processedImageUri: null,
    }),
}));
