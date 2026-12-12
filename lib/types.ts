export type Platform = 'yt' | 'tt' | 'ig';
export type ImageTool = 'ir' | 'ip' | 'ibg' | 'iq' | 'imgconv' | 'pdforg' | 'imgzip' | 'ocr' | 'lhpdf';
export type CreatorTool = 'caps' | 'trans' | 'vtools' | 'wa';
export type AiTool = 'food' | 'pers';
export type UtilTool = 'pass' | 'bill' | 'conv' | 'sleep' | 'bmi' | 'spin' | 'pomo' | 'notes' | 'read' | 'habit' | 'tip' | 'emi' | 'save' | 'age' | 'vaudio';
export type HealthTool = 'water' | 'cal';
export type DailyLifeTool = 'wclock' | 'cdown' | 'namepick' | 'qr' | 'color';
export type TextDevTool = 'wc' | 'json' | 'b64' | 'regex' | 'html';
export type FunTool = 'coindice' | 'numguess' | 'zodiac';
export type Tab = Platform | CreatorTool | ImageTool | AiTool | UtilTool | HealthTool | DailyLifeTool | TextDevTool | FunTool;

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
