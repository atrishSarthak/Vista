// ─── Country ─────────────────────────────────────────────────────────────────

export interface CountryDimensions {
  widthMM: number;
  heightMM: number;
  widthPx: number;
  heightPx: number;
  dpi: number;
}

export interface CountryValidations {
  requireBothEars: boolean;
  requireNeutralExpression: boolean;
  requireWhiteBackground: boolean;
  allowHeadwear: boolean;
  maxTiltDegrees: number;
  minEyeAspectRatio: number;
  minBlurScore: number;
  minBrightness: number;
  maxBrightness: number;
  maxFaceOffsetPercent: number;
}

export interface Country {
  _id?: string; // Convex document ID (added by Convex on insert)
  id: string;
  name: string;
  flag: string;
  region: string;
  isActive: boolean;
  backgroundColorHex: string;
  backgroundType: 'white' | 'light-grey' | 'off-white';
  dimensions: CountryDimensions;
  faceHeightRatio: { min: number; max: number };
  headWidthRatio: { min: number; max: number };
  topMarginRatio: number;
  rules: string[];
  validations: CountryValidations;
}

// ─── Photo Session ────────────────────────────────────────────────────────────

export type SessionStatus = 'uploaded' | 'validated' | 'processed' | 'downloaded';

export interface PhotoSession {
  sessionId: string;
  countryId: string;
  originalImageUrl?: string;
  processedImageUrl?: string;
  validationResult?: ValidationResult;
  confidenceScore?: number;
  status: SessionStatus;
  createdAt: number;
}

// ─── Validation Result ────────────────────────────────────────────────────────

export interface CheckResult {
  pass: boolean;
  message: string | null;
}

export interface BlurCheckResult extends CheckResult {
  score: number;
}

export interface LightingCheckResult extends CheckResult {
  brightness: number;
}

export interface FaceSizeCheckResult extends CheckResult {
  ratio: number;
}

export interface FaceCenteredCheckResult extends CheckResult {
  offset: number;
}

export interface HeadTiltCheckResult extends CheckResult {
  angle: number;
}

export interface EyesOpenCheckResult extends CheckResult {
  ear_score: number;
}

export interface ValidationChecks {
  face_detected: CheckResult;
  single_face: CheckResult;
  blur: BlurCheckResult;
  lighting: LightingCheckResult;
  face_size: FaceSizeCheckResult;
  face_centered: FaceCenteredCheckResult;
  head_tilt: HeadTiltCheckResult;
  eyes_open: EyesOpenCheckResult;
}

export interface FaceBBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ValidationFlag {
  code: string;
  severity: string;
  message: string;
  details: Record<string, unknown>;
}

export interface ValidationResult {
  status: 'success' | 'retake_required';
  // success fields
  processed_image?: string; // base64 JPEG
  applied_fixes?: string[];
  country_spec?: Record<string, unknown>;
  // retake fields
  flags?: ValidationFlag[];
  // shared
  validation_details?: Record<string, unknown>;
  // legacy fields (kept for store compatibility)
  overall_valid?: boolean;
  confidence_score?: number;
  blocking_issue?: string | null;
  checks?: ValidationChecks;
  face_bbox?: FaceBBox;
}

// ─── Live Validation ──────────────────────────────────────────────────────────

export interface LiveFlag {
  rule: string;
  message: string;
  severity: 'hard' | 'soft';
}

export interface LiveValidationResult {
  hard_flags: LiveFlag[];
  soft_flags: LiveFlag[];
  head_tilt_degrees: number;
  face_centered: boolean;
  face_size_ratio: number;
  capture_allowed: boolean;
}

// ─── Zustand Store ────────────────────────────────────────────────────────────

export interface VisaSnapStore {
  selectedCountry: Country | null;
  sessionId: string | null;
  originalImageUri: string | null;
  validationResult: ValidationResult | null;
  processedImageUri: string | null;
  setCountry: (c: Country | null) => void;
  setSession: (id: string) => void;
  setOriginalImage: (uri: string) => void;
  setValidation: (r: ValidationResult) => void;
  setProcessedImage: (uri: string) => void;
  reset: () => void;
}
