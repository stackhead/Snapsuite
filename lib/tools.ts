import type { LucideIcon } from 'lucide-react';
import {
  Activity, AppWindow, Archive, ArrowLeftRight, AudioWaveform, Binary, Blend, BookOpen, Braces, Brain, Cake, Calculator, CalendarClock, Captions, ChefHat, ClipboardList, Clock3, Code2, Combine, Contrast, Crop, Dices, Diff, Download, Droplets, EyeOff, FileAudio, FileCode2, FileImage, FileLock2, FileOutput, FilePenLine, FilePlus2, FileSignature, FileSpreadsheet, FileText, FileType, FileType2, Film, Fingerprint, Flame, Frame, GalleryHorizontal, Gauge, GitCompare, GitCompareArrows, Globe, Globe2, Grid3x3, Hash, ImageIcon, ImagePlay, KeyRound, KeySquare, Landmark, LayoutGrid, Lock, LockOpen, Maximize2, MessageCircle, Mic, Minimize2, Moon, Music, Palette, PiggyBank, Presentation, QrCode, Receipt, ScanBarcode, ScanLine, ScanSearch, ScanText, Scissors, ScreenShare, SearchCode, ShieldOff, Shrink, Shuffle, Signature, Sparkles, Stamp, Star, StickyNote, Subtitles, Tags, Target, Timer, Type, Users, Users2, Wand2, Wrench,
} from 'lucide-react';

export type CategoryId = 'download' | 'creator' | 'av' | 'social' | 'image' | 'pdf' | 'text' | 'design' | 'utils' | 'daily' | 'fun';

const ALL_CATEGORIES: { id: CategoryId; name: string }[] = [
  { id: 'download', name: 'Download & Convert' },
  { id: 'creator', name: 'Creator & Video' },
  { id: 'av', name: 'Audio & Video' },
  { id: 'social', name: 'Social Media' },
  { id: 'image', name: 'Images' },
  { id: 'pdf', name: 'PDF & Docs' },
  { id: 'text', name: 'Text & Dev' },
  { id: 'design', name: 'Colour & Design' },
  { id: 'utils', name: 'Calculators' },
  { id: 'daily', name: 'Daily' },
  { id: 'fun', name: 'Fun' },
];

export interface ToolDef {
  slug: string;
  name: string;
  desc: string;
  icon: LucideIcon;
  color: string;
  category: CategoryId;
  keywords?: string;
}

const ALL_TOOLS: ToolDef[] = [
  // Downloads
  { slug: 'downloader', name: 'Video Downloader', desc: 'Save YouTube, TikTok and Instagram videos', icon: Download, color: '#ef4444', category: 'download', keywords: 'youtube tiktok instagram reel save mp4 mp3' },

  // Creator & Video
  { slug: 'auto-captions', name: 'Auto Captions', desc: 'Write captions and burn them into a video', icon: Captions, color: '#facc15', category: 'creator', keywords: 'subtitles whisper urdu burn srt' },
  { slug: 'transcript', name: 'Transcript', desc: 'Get text from a video link or file', icon: FileAudio, color: '#a855f7', category: 'creator', keywords: 'speech to text whisper srt' },
  { slug: 'video-tools', name: 'Video Tools', desc: 'Trim, compress, 9:16, mute, thumbnail', icon: Film, color: '#f43f5e', category: 'creator', keywords: 'cut crop vertical reel' },
  { slug: 'video-to-audio', name: 'Video → Audio', desc: 'Pull the audio out of a video', icon: Music, color: '#ef4444', category: 'av', keywords: 'mp3 extract' },
  { slug: 'whatsapp-link', name: 'WhatsApp Link', desc: 'wa.me link with message, ref code and QR', icon: MessageCircle, color: '#25d366', category: 'creator', keywords: 'wa chat ref' },

  // Images
  { slug: 'image-resize', name: 'Resize Image', desc: 'Change image size', icon: Maximize2, color: '#3b82f6', category: 'image' },
  { slug: 'image-compress', name: 'Compress Image', desc: 'Make images smaller (JPG / WebP)', icon: Minimize2, color: '#0ea5e9', category: 'image', keywords: 'shrink optimize' },
  { slug: 'bg-remove', name: 'Remove Background', desc: 'Cut out the subject automatically', icon: Wand2, color: '#10b981', category: 'image', keywords: 'transparent png' },
  { slug: 'upscale', name: 'AI Upscale', desc: 'Make images 2×–4× bigger and sharper', icon: Sparkles, color: '#f97316', category: 'image', keywords: 'esrgan enhance' },
  { slug: 'image-convert', name: 'Convert Image', desc: 'PNG, JPG, WebP and more', icon: ImageIcon, color: '#6366f1', category: 'image', keywords: 'format' },
  { slug: 'ocr', name: 'Image → Text', desc: 'Read text from an image (English / Urdu)', icon: ScanText, color: '#84cc16', category: 'image', keywords: 'ocr scan' },

  // PDF
  { slug: 'images-to-pdf', name: 'Images → PDF', desc: 'Turn images into one PDF', icon: FileText, color: '#eab308', category: 'pdf' },
  { slug: 'pdf-organizer', name: 'PDF Organizer', desc: 'Merge, split, reorder, extract, rotate', keywords: 'merge split remove extract pages', icon: FilePlus2, color: '#ef4444', category: 'pdf' },
  { slug: 'letterhead-pdf', name: 'Letterhead PDF', desc: 'Write a document on your letterhead', icon: FileSignature, color: '#5b4fd9', category: 'pdf', keywords: 'agreement letter' },

  // Text & Dev
  { slug: 'word-counter', name: 'Word Counter', desc: 'Words, characters, reading time', icon: Type, color: '#3b82f6', category: 'text' },
  { slug: 'reading-time', name: 'Reading Time', desc: 'How long a text takes to read', icon: BookOpen, color: '#3b82f6', category: 'text' },
  { slug: 'json', name: 'JSON Formatter', desc: 'Format and check JSON', icon: Braces, color: '#eab308', category: 'text' },
  { slug: 'base64', name: 'Base64', desc: 'Encode and decode Base64', icon: Binary, color: '#a855f7', category: 'text' },
  { slug: 'regex', name: 'Regex Tester', desc: 'Test regular expressions', icon: SearchCode, color: '#14b8a6', category: 'text' },
  { slug: 'html-preview', name: 'HTML Preview', desc: 'Paste HTML and see it', icon: Code2, color: '#eab308', category: 'text' },
  { slug: 'password', name: 'Password Generator', desc: 'Strong random passwords', icon: KeyRound, color: '#3b82f6', category: 'text' },

  // Calculators
  { slug: 'unit-converter', name: 'Unit Converter', desc: 'Length, weight, temperature…', icon: ArrowLeftRight, color: '#14b8a6', category: 'utils' },
  { slug: 'bill-split', name: 'Bill Split', desc: 'Split a bill between people', icon: Users, color: '#10b981', category: 'utils' },
  { slug: 'loan-emi', name: 'Loan EMI', desc: 'Monthly instalment calculator', icon: Landmark, color: '#10b981', category: 'utils' },
  { slug: 'savings', name: 'Savings Goal', desc: 'How much to save each month', icon: PiggyBank, color: '#6366f1', category: 'utils' },
  { slug: 'tip', name: 'Tip Calculator', desc: 'Tip and per-person total', icon: Receipt, color: '#eab308', category: 'utils' },
  { slug: 'bmi', name: 'BMI', desc: 'Body mass index', icon: Activity, color: '#ec4899', category: 'utils' },
  { slug: 'calories', name: 'Calories', desc: 'Daily calorie estimate', icon: Flame, color: '#ef4444', category: 'utils' },
  { slug: 'age', name: 'Age Calculator', desc: 'Exact age from a birth date', icon: Cake, color: '#14b8a6', category: 'utils' },

  // Daily
  { slug: 'qr', name: 'QR Code', desc: 'Make a QR code', icon: QrCode, color: '#14b8a6', category: 'daily' },
  { slug: 'color', name: 'Colour Picker', desc: 'Pick and convert colours', icon: Palette, color: '#ec4899', category: 'design', keywords: 'hex rgb' },
  { slug: 'world-clock', name: 'World Clock', desc: 'Time in other cities', icon: Globe2, color: '#3b82f6', category: 'daily', keywords: 'timezone' },
  { slug: 'countdown', name: 'Countdown', desc: 'Days until a date', icon: CalendarClock, color: '#ef4444', category: 'daily' },
  { slug: 'pomodoro', name: 'Pomodoro', desc: 'Focus timer', icon: Timer, color: '#ef4444', category: 'daily' },
  { slug: 'notes', name: 'Notes', desc: 'Quick notepad', icon: StickyNote, color: '#eab308', category: 'daily' },
  { slug: 'habits', name: 'Habits', desc: 'Daily habit tracker', icon: Target, color: '#6366f1', category: 'daily' },
  { slug: 'sleep', name: 'Sleep', desc: 'Best times to sleep or wake', icon: Moon, color: '#6366f1', category: 'daily' },
  { slug: 'water', name: 'Water', desc: 'Water intake tracker', icon: Droplets, color: '#3b82f6', category: 'daily' },

  // Fun
  { slug: 'recipe-ideas', name: 'Recipe Ideas', desc: 'What to cook from what you have', icon: ChefHat, color: '#ea580c', category: 'fun' },
  { slug: 'personality', name: 'Personality Quiz', desc: 'A quick, light quiz', icon: Brain, color: '#8b5cf6', category: 'fun' },
  { slug: 'decision', name: 'Decision Spinner', desc: 'Let the wheel decide', icon: Shuffle, color: '#ef4444', category: 'fun' },
  { slug: 'name-picker', name: 'Name Picker', desc: 'Pick a random name', icon: Users2, color: '#a855f7', category: 'fun' },
  { slug: 'coin-dice', name: 'Coin & Dice', desc: 'Flip a coin or roll dice', icon: Dices, color: '#eab308', category: 'fun' },
  { slug: 'number-game', name: 'Number Game', desc: 'Guess the number', icon: Hash, color: '#ef4444', category: 'fun' },
  { slug: 'zodiac', name: 'Zodiac', desc: 'Find a zodiac sign', icon: Star, color: '#a855f7', category: 'fun' },
  { slug: 'audio-trimmer', name: 'Audio Trimmer', desc: 'Cut audio with fades, save MP3 or WAV', icon: Scissors, color: '#10b981', category: 'av' },
  { slug: 'audio-normalizer', name: 'Audio Normalizer', desc: 'Fix loudness for social, podcast, TV', icon: Gauge, color: '#f59e0b', category: 'av' },
  { slug: 'video-to-gif', name: 'Video to GIF', desc: 'Turn up to 15 s of video into a GIF', icon: ImagePlay, color: '#ec4899', category: 'av' },
  { slug: 'frame-extractor', name: 'Frame Extractor', desc: 'Grab frames or make a contact sheet', icon: LayoutGrid, color: '#6366f1', category: 'av' },
  { slug: 'waveform-image', name: 'Waveform Image', desc: 'Turn audio into a waveform picture', icon: AudioWaveform, color: '#06b6d4', category: 'av' },
  { slug: 'subtitle-converter', name: 'Subtitle Converter', desc: 'SRT ↔ VTT, shift timings, fix fps', icon: Subtitles, color: '#eab308', category: 'av' },
  { slug: 'screen-recorder', name: 'Screen Recorder', desc: 'Record your screen and mic in browser', icon: ScreenShare, color: '#f97316', category: 'av' },
  { slug: 'voice-recorder', name: 'Voice Recorder', desc: 'Record voice takes with a level meter', icon: Mic, color: '#8b5cf6', category: 'av' },
  { slug: 'pdf-to-images', name: 'PDF → Images', desc: 'Turn PDF pages into PNG or JPG images', icon: FileImage, color: '#f59e0b', category: 'pdf' },
  { slug: 'pdf-rotate-crop', name: 'Rotate & Crop PDF', desc: 'Rotate pages and trim margins', icon: Crop, color: '#06b6d4', category: 'pdf' },
  { slug: 'pdf-page-numbers', name: 'PDF Page Numbers', desc: 'Add page numbers or a text stamp', icon: Hash, color: '#8b5cf6', category: 'pdf' },
  { slug: 'pdf-compress', name: 'Compress Scanned PDF', desc: 'Shrink scanned PDFs (pages become images)', icon: Minimize2, color: '#22c55e', category: 'pdf' },
  { slug: 'markdown-to-doc', name: 'Markdown → Word / HTML', desc: 'Write Markdown, export as .docx or .html', icon: FileType2, color: '#2563eb', category: 'pdf' },
  { slug: 'matte-generator', name: 'Square Fit / Matte', desc: 'Fit any photo on a square, 4:5 or 9:16', icon: Frame, color: '#ec4899', category: 'social' },
  { slug: 'carousel-splitter', name: 'Carousel Splitter', desc: 'Cut a wide photo into swipeable IG slides', icon: GalleryHorizontal, color: '#d946ef', category: 'social' },
  { slug: 'social-cropper', name: 'Social Media Cropper', desc: 'Exact crops for IG, Story, YouTube, X', icon: Crop, color: '#f97316', category: 'social' },
  { slug: 'watermark', name: 'Watermark', desc: 'Add text or logo watermark to many photos', icon: Stamp, color: '#38bdf8', category: 'social' },
  { slug: 'metadata-stripper', name: 'Remove Photo Metadata', desc: 'See and remove EXIF, GPS and camera data', icon: ShieldOff, color: '#22c55e', category: 'image' },
  { slug: 'image-splitter', name: 'Image Grid Splitter', desc: 'Cut an image into a grid of tiles', icon: Grid3x3, color: '#a855f7', category: 'image' },
  { slug: 'image-stitcher', name: 'Image Stitcher', desc: 'Join photos side by side, stacked or grid', icon: Combine, color: '#14b8a6', category: 'image' },
  { slug: 'favicon-generator', name: 'Favicon Generator', desc: 'favicon.ico + app icons + HTML tags', icon: AppWindow, color: '#6366f1', category: 'image' },
  { slug: 'image-diff', name: 'Image Compare', desc: 'Compare two images, see what changed', icon: Diff, color: '#f43f5e', category: 'image' },
  { slug: 'palette-extractor', name: 'Colour Palette from Image', desc: 'Get the main colours from an image', icon: Palette, color: '#eab308', category: 'design' },
  { slug: 'text-diff', name: 'Text Diff', desc: 'Compare two texts, see adds & removals', icon: GitCompare, color: '#f59e0b', category: 'text' },
  { slug: 'uuid-generator', name: 'UUID Generator', desc: 'Bulk UUID v4/v7 and short random IDs', icon: Fingerprint, color: '#8b5cf6', category: 'text' },
  { slug: 'jwt-decoder', name: 'JWT Decoder', desc: 'Read JWT header, payload and expiry', icon: KeySquare, color: '#ec4899', category: 'text' },
  { slug: 'cron-builder', name: 'Cron Builder', desc: 'Build cron schedules, see next runs', icon: CalendarClock, color: '#06b6d4', category: 'text' },
  { slug: 'meta-tags', name: 'Meta Tag Generator', desc: 'SEO, Open Graph & Twitter tags + preview', icon: Tags, color: '#22c55e', category: 'text' },
  { slug: 'hash-encode', name: 'Hash & Encode', desc: 'URL/HTML encode and SHA hashes of files', icon: Hash, color: '#0ea5e9', category: 'text' },
  { slug: 'barcode-generator', name: 'Barcode Generator', desc: 'EAN, UPC, Code128, PDF417, Aztec & more', icon: ScanBarcode, color: '#f97316', category: 'text' },
  { slug: 'file-encrypt', name: 'File Encrypt', desc: 'Lock files with a password (AES-256)', icon: FileLock2, color: '#10b981', category: 'text' },
  { slug: 'contrast-checker', name: 'Contrast Checker', desc: 'WCAG colour contrast with fix suggestions', icon: Contrast, color: '#a3e635', category: 'design' },
  { slug: 'gradient-maker', name: 'Gradient Maker', desc: 'CSS gradients, copy code or save PNG', icon: Blend, color: '#d946ef', category: 'design' },
  { slug: 'scientific-calculator', name: 'Scientific Calculator', desc: 'Trig, logs, powers, memory and history', icon: Calculator, color: '#3b82f6', category: 'utils' },
  { slug: 'time-tools', name: 'Time Tools', desc: 'Unix time, time zones and date maths', icon: Clock3, color: '#14b8a6', category: 'utils' },
  { slug: 'office-to-pdf', name: 'Office to PDF', desc: 'Word, PowerPoint, Excel to PDF', icon: FileOutput, color: '#3b82f6', category: 'pdf' },
  { slug: 'pdf-to-word', name: 'PDF to Word', desc: 'Turn a PDF into an editable .docx', icon: FileType, color: '#0ea5e9', category: 'pdf' },
  { slug: 'pdf-protect', name: 'Protect PDF', desc: 'Add an AES-256 password and limits', icon: Lock, color: '#f59e0b', category: 'pdf' },
  { slug: 'pdf-unlock', name: 'Unlock PDF', desc: 'Remove a PDF password you know', icon: LockOpen, color: '#10b981', category: 'pdf' },
  { slug: 'pdf-repair', name: 'Repair PDF', desc: 'Fix damaged PDFs that won\'t open', icon: Wrench, color: '#a855f7', category: 'pdf' },
  { slug: 'pdf-to-pdfa', name: 'PDF to PDF/A', desc: 'Archive-ready PDF/A-2b copy', icon: Archive, color: '#14b8a6', category: 'pdf' },
  { slug: 'html-to-pdf', name: 'HTML to PDF', desc: 'HTML code, file or web page to PDF', icon: Globe, color: '#ec4899', category: 'pdf' },
  { slug: 'pdf-compress-pro', name: 'Compress PDF', desc: 'Smaller PDF, text stays selectable', icon: Shrink, color: '#84cc16', category: 'pdf' },
  { slug: 'pdf-edit', name: 'Edit PDF', desc: 'Add text, images and shapes to a PDF', icon: FilePenLine, color: '#8b5cf6', category: 'pdf' },
  { slug: 'pdf-sign', name: 'Sign PDF', desc: 'Draw, type or upload your signature', icon: Signature, color: '#6366f1', category: 'pdf' },
  { slug: 'pdf-forms', name: 'Fill PDF Form', desc: 'Fill in PDF form fields, then flatten', icon: ClipboardList, color: '#14b8a6', category: 'pdf' },
  { slug: 'pdf-watermark', name: 'PDF Watermark', desc: 'Stamp text or a logo on PDF pages', icon: Stamp, color: '#0ea5e9', category: 'pdf' },
  { slug: 'pdf-redact', name: 'Redact PDF', desc: 'Black out private text for real', icon: EyeOff, color: '#dc2626', category: 'pdf' },
  { slug: 'pdf-ocr', name: 'OCR PDF', desc: 'Make scanned PDFs searchable', icon: ScanSearch, color: '#84cc16', category: 'pdf' },
  { slug: 'scan-to-pdf', name: 'Scan to PDF', desc: 'Photograph paper pages into a clean PDF', icon: ScanLine, color: '#22c55e', category: 'pdf' },
  { slug: 'pdf-compare', name: 'Compare PDFs', desc: 'Spot text and visual changes in two PDFs', icon: GitCompareArrows, color: '#f97316', category: 'pdf' },
  { slug: 'pdf-to-markdown', name: 'PDF → Markdown', desc: 'Turn PDF text into clean Markdown', icon: FileCode2, color: '#06b6d4', category: 'pdf' },
  { slug: 'pdf-to-excel', name: 'PDF → Excel', desc: 'Pull tables out into .xlsx or CSV', icon: FileSpreadsheet, color: '#16a34a', category: 'pdf' },
  { slug: 'pdf-to-ppt', name: 'PDF → PowerPoint', desc: 'Turn each PDF page into a slide', icon: Presentation, color: '#ea580c', category: 'pdf' },
  { slug: 'universal-converter', name: 'Universal Converter', desc: 'Any file to any format: docs, video, images…', icon: ArrowLeftRight, color: '#ef4444', category: 'download' },
];

/** Tools that need ffmpeg, LibreOffice, yt-dlp, etc. on the server. Hidden when NEXT_PUBLIC_LITE=1 (e.g. Vercel). */
const SERVER_ONLY = new Set([
  'downloader', 'auto-captions', 'transcript', 'video-tools', 'audio-trimmer', 'audio-normalizer',
  'video-to-gif', 'waveform-image', 'office-to-pdf', 'pdf-to-word', 'pdf-protect', 'pdf-unlock',
  'pdf-repair', 'pdf-to-pdfa', 'html-to-pdf', 'pdf-compress-pro', 'universal-converter',
]);

export const LITE = process.env.NEXT_PUBLIC_LITE === '1';
export const TOOLS: ToolDef[] = LITE ? ALL_TOOLS.filter(t => !SERVER_ONLY.has(t.slug)) : ALL_TOOLS;

export const CATEGORIES = ALL_CATEGORIES.filter(c => TOOLS.some(t => t.category === c.id));

export const TOOL_MAP: Record<string, ToolDef> = Object.fromEntries(TOOLS.map(t => [t.slug, t]));

export function toolsIn(category: CategoryId) {
  return TOOLS.filter(t => t.category === category);
}

export function searchTools(q: string) {
  const s = q.trim().toLowerCase();
  if (!s) return TOOLS;
  return TOOLS.filter(t =>
    `${t.name} ${t.desc} ${t.keywords ?? ''} ${t.category}`.toLowerCase().includes(s),
  );
}
