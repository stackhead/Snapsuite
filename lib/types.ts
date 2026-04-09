export type Platform = 'yt' | 'tt' | 'ig';
export type ImageTool = 'ir' | 'ip' | 'ibg' | 'iq';
export type AiTool = 'food' | 'pers';
export type UtilTool = 'pass' | 'bill' | 'conv' | 'sleep' | 'bmi' | 'spin';
export type Tab = Platform | ImageTool | AiTool | UtilTool;

export interface VerifyRequest {
  platform: Platform;
  url: string;
}

export interface VerifyResponse {
  valid: boolean;
  reason?: string;
}

export interface FetchRequest {
  platform: Platform;
  url: string;
}

export interface VideoFormat {
  id: string;
  quality: string;
  ext: string;
  mime: string;
  sizeLabel?: string;
  downloadPath: string;
}

export interface FetchResponse {
  platform: Platform;
  url: string;
  title: string;
  thumbnail: string;
  previewUrl: string;
  formats: VideoFormat[];
}

export interface HistoryItem {
  platform: Platform;
  url: string;
  title: string;
  timestamp: number;
}

export interface ExtractorResult {
  title: string;
  thumbnail: string;
  previewUrl: string;
  formats: VideoFormat[];
}

export interface Extractor {
  verifyUrl: (url: string) => VerifyResponse;
  fetchInfo: (url: string) => Promise<ExtractorResult>;
}
