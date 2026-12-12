// Universal Converter: format catalogue + routing. Shared by the client picker and the server
// (no Node imports). A route is 1–2 steps; each step names the engine ("via") that runs it and
// the capability tokens it needs. The server probes which tokens exist and the UI hides the rest.

export type Category =
  | 'document' | 'ebook' | 'font' | 'image' | 'presentation' | 'spreadsheet' | 'vector' | 'video' | 'audio';

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: 'document', label: 'Document' },
  { id: 'ebook', label: 'Ebook' },
  { id: 'font', label: 'Font' },
  { id: 'image', label: 'Image' },
  { id: 'presentation', label: 'Presentation' },
  { id: 'spreadsheet', label: 'Spreadsheet' },
  { id: 'vector', label: 'Vector' },
  { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Audio' },
];

/** How a format is handled. */
export type Kind =
  | 'video' | 'audio' | 'raster' | 'ps' | 'pdf' | 'djvu' | 'writer' | 'markup'
  | 'ebook' | 'slides' | 'sheet' | 'vector' | 'draw' | 'font';

export interface FormatDef {
  ext: string;
  label: string;
  name: string;
  category: Category;
  /** Extra categories the format is also listed under in the picker. */
  also?: Category[];
  kind: Kind;
  read: boolean;
  write: boolean;
}

export type Via =
  | 'ffmpeg' | 'image' | 'soffice' | 'soffice-pdf' | 'pandoc' | 'calibre' | 'font'
  | 'inkscape' | 'gs' | 'pdftext' | 'ddjvu';

export interface Step { via: Via; from: string; to: string }
export interface Route { steps: Step[]; needs: string[] }
/** Capability tokens reported by GET /api/convert. */
export interface Caps { tokens: string[] }

type RW = 'rw' | 'r' | 'w';
const FORMATS_: FormatDef[] = [];
function add(category: Category, kind: Kind, rw: RW, list: [string, string][], also?: Category[]) {
  for (const [ext, name] of list) {
    FORMATS_.push({ ext, label: ext.toUpperCase(), name, category, kind, read: rw.includes('r'), write: rw.includes('w'), ...(also ? { also } : {}) });
  }
}

// ---- Video -------------------------------------------------------------------------------
add('video', 'video', 'rw', [
  ['mp4', 'MPEG-4 video'], ['mov', 'QuickTime'], ['mkv', 'Matroska'], ['webm', 'WebM'], ['avi', 'AVI'],
  ['wmv', 'Windows Media Video'], ['flv', 'Flash Video'], ['m4v', 'MPEG-4 (iTunes)'], ['3gp', '3GPP'],
  ['3g2', '3GPP2'], ['mpeg', 'MPEG'], ['mpg', 'MPEG'], ['ts', 'MPEG transport stream'], ['mts', 'AVCHD'],
  ['m2ts', 'Blu-ray BDAV'], ['vob', 'DVD video'], ['ogv', 'Ogg video'], ['mxf', 'Material Exchange Format'],
  ['dv', 'Digital Video'], ['swf', 'Shockwave Flash'],
]);
add('video', 'video', 'r', [
  ['rm', 'RealMedia'], ['rmvb', 'RealMedia VBR'], ['wtv', 'Windows Recorded TV'], ['dvr-ms', 'Microsoft DVR'],
  ['dvr', 'Microsoft DVR'], ['cavs', 'Chinese AVS'], ['mod', 'Camcorder MOD'], ['3gpp', '3GPP'],
]);
// ---- Audio -------------------------------------------------------------------------------
add('audio', 'audio', 'rw', [
  ['mp3', 'MP3'], ['wav', 'WAVE'], ['m4a', 'MPEG-4 audio'], ['aac', 'AAC (ADTS)'], ['ogg', 'Ogg Vorbis'],
  ['oga', 'Ogg audio'], ['opus', 'Opus'], ['flac', 'FLAC lossless'], ['aiff', 'Audio IFF'], ['wma', 'Windows Media Audio'],
]);
add('audio', 'audio', 'r', [['amr', 'Adaptive Multi-Rate']]);
// ---- Image -------------------------------------------------------------------------------
add('image', 'raster', 'rw', [['png', 'Portable Network Graphics']], ['vector']);
add('image', 'raster', 'rw', [
  ['jpg', 'JPEG'], ['jpeg', 'JPEG'], ['jpe', 'JPEG'], ['jfif', 'JPEG (JFIF)'], ['webp', 'WebP'], ['gif', 'GIF'],
  ['avif', 'AV1 image'], ['bmp', 'Windows bitmap'], ['tiff', 'TIFF'], ['tif', 'TIFF'], ['ico', 'Windows icon'],
  ['icns', 'macOS icon'], ['tga', 'Truevision Targa'], ['pcx', 'PC Paintbrush'], ['ppm', 'Portable pixmap'],
  ['jp2', 'JPEG 2000'], ['j2k', 'JPEG 2000 codestream'], ['jpf', 'JPEG 2000 (JPX)'], ['jxl', 'JPEG XL'],
]);
add('image', 'raster', 'r', [
  ['heic', 'Apple HEIC'], ['heif', 'HEIF'], ['psd', 'Photoshop (flattened)'], ['psb', 'Photoshop large (flattened)'],
]);
add('image', 'raster', 'r', [
  ['3fr', 'Hasselblad RAW'], ['arw', 'Sony RAW'], ['cr2', 'Canon RAW 2'], ['cr3', 'Canon RAW 3'], ['crw', 'Canon RAW'],
  ['dcr', 'Kodak RAW'], ['dng', 'Adobe DNG'], ['erf', 'Epson RAW'], ['iiq', 'Phase One RAW'], ['kdc', 'Kodak RAW'],
  ['mos', 'Leaf RAW'], ['mrw', 'Minolta RAW'], ['nef', 'Nikon RAW'], ['orf', 'Olympus RAW'], ['pef', 'Pentax RAW'],
  ['raf', 'Fujifilm RAW'], ['raw', 'Camera RAW'], ['rw2', 'Panasonic RAW'],
]);
add('image', 'ps', 'r', [['ps', 'PostScript']]);
add('image', 'draw', 'r', [['odg', 'OpenDocument drawing'], ['pub', 'Microsoft Publisher']]);
// ---- Document ----------------------------------------------------------------------------
add('document', 'pdf', 'rw', [['pdf', 'Portable Document Format']], ['ebook', 'vector']);
add('document', 'writer', 'rw', [['docx', 'Word document']], ['ebook']);
add('document', 'writer', 'rw', [['doc', 'Word 97–2003'], ['docm', 'Word macro-enabled'], ['dot', 'Word 97 template'], ['dotx', 'Word template']]);
add('document', 'writer', 'rw', [['odt', 'OpenDocument text'], ['rtf', 'Rich Text Format'], ['txt', 'Plain text'], ['html', 'Web page']], ['ebook']);
add('document', 'writer', 'r', [['htm', 'Web page']], ['ebook']);
add('document', 'writer', 'r', [
  ['wps', 'Microsoft Works'], ['wpd', 'WordPerfect'], ['lwp', 'Lotus Word Pro'], ['hwp', 'Hangul'],
  ['abw', 'AbiWord'], ['zabw', 'AbiWord (compressed)'], ['pages', 'Apple Pages'],
]);
add('document', 'markup', 'rw', [['md', 'Markdown'], ['rst', 'reStructuredText'], ['tex', 'LaTeX']]);
add('document', 'djvu', 'r', [['djvu', 'DjVu']]);
// ---- Ebook -------------------------------------------------------------------------------
add('ebook', 'ebook', 'rw', [
  ['epub', 'EPUB'], ['mobi', 'Mobipocket'], ['azw3', 'Kindle KF8'], ['fb2', 'FictionBook'], ['htmlz', 'Zipped HTML'],
  ['lit', 'Microsoft Reader'], ['lrf', 'Sony BBeB'], ['pdb', 'Palm eReader'], ['pml', 'Palm Markup'],
  ['rb', 'RocketBook'], ['tcr', 'Psion TCR'], ['txtz', 'Zipped text'],
]);
// Calibre 7's SNB reader fails even on its own output, so SNB is offered as a target only.
add('ebook', 'ebook', 'w', [['snb', 'Shanda Bambook']]);
add('ebook', 'ebook', 'r', [
  ['azw', 'Kindle'], ['azw4', 'Kindle print replica'], ['prc', 'Mobipocket PRC'], ['cbz', 'Comic book ZIP'],
  ['cbr', 'Comic book RAR'], ['cbc', 'Comic book collection'], ['chm', 'Compiled HTML help'],
]);
// ---- Font --------------------------------------------------------------------------------
add('font', 'font', 'rw', [
  ['ttf', 'TrueType'], ['otf', 'OpenType (CFF)'], ['woff', 'Web Open Font'], ['woff2', 'Web Open Font 2'], ['eot', 'Embedded OpenType'],
]);
// ---- Presentation ------------------------------------------------------------------------
add('presentation', 'slides', 'rw', [
  ['pptx', 'PowerPoint'], ['ppt', 'PowerPoint 97–2003'], ['pptm', 'PowerPoint macro-enabled'], ['pps', 'PowerPoint 97 show'],
  ['ppsx', 'PowerPoint show'], ['pot', 'PowerPoint 97 template'], ['potx', 'PowerPoint template'], ['odp', 'OpenDocument presentation'],
]);
add('presentation', 'slides', 'r', [['key', 'Apple Keynote'], ['dps', 'Kingsoft Presentation']]);
// ---- Spreadsheet -------------------------------------------------------------------------
add('spreadsheet', 'sheet', 'rw', [
  ['xlsx', 'Excel'], ['xls', 'Excel 97–2003'], ['xlsm', 'Excel macro-enabled'], ['ods', 'OpenDocument spreadsheet'], ['csv', 'Comma-separated values'],
]);
add('spreadsheet', 'sheet', 'r', [['numbers', 'Apple Numbers'], ['et', 'Kingsoft Spreadsheet']]);
// ---- Vector ------------------------------------------------------------------------------
add('vector', 'vector', 'rw', [['svg', 'Scalable Vector Graphics'], ['svgz', 'Compressed SVG'], ['emf', 'Enhanced Metafile'], ['wmf', 'Windows Metafile']]);
add('vector', 'ps', 'rw', [['eps', 'Encapsulated PostScript']], ['image']);
add('vector', 'vector', 'r', [['ai', 'Adobe Illustrator']]);
add('vector', 'draw', 'r', [['cdr', 'CorelDRAW'], ['vsd', 'Microsoft Visio'], ['cgm', 'Computer Graphics Metafile']]);

export const FORMATS: readonly FormatDef[] = FORMATS_;
const BY_EXT = new Map(FORMATS_.map((f) => [f.ext, f]));

export function getFormat(ext: string | null | undefined): FormatDef | undefined {
  return ext ? BY_EXT.get(ext.toLowerCase()) : undefined;
}

/** Lower-case extension of a file name ("Clip.MP4" → "mp4"), or '' if none. */
export function extOf(name: string): string {
  const m = /\.([a-z0-9-]{1,10})$/i.exec(name || '');
  return m ? m[1].toLowerCase() : '';
}

export function inCategory(f: FormatDef, c: Category) {
  return f.category === c || !!f.also?.includes(c);
}

// ---- Routing -----------------------------------------------------------------------------
const exts = (kind: Kind, mode: 'read' | 'write') => FORMATS_.filter((f) => f.kind === kind && f[mode]).map((f) => f.ext);
const VIDEO_W = exts('video', 'write');
const AUDIO_W = exts('audio', 'write');
export const RASTER_W = exts('raster', 'write');
const WRITER_W = exts('writer', 'write');
const EBOOK_W = exts('ebook', 'write');
const SLIDES_W = exts('slides', 'write');
const SHEET_W = exts('sheet', 'write');
const FONT_W = exts('font', 'write');
const MARKUP = ['md', 'rst', 'tex'];
const VECTOR_OUT = ['svg', 'svgz', 'pdf', 'eps', 'emf', 'wmf', 'png'];
const CALIBRE_DOCS = ['docx', 'odt', 'rtf', 'txt', 'html', 'htm'];
const PANDOC_IN = ['docx', 'odt', 'html', 'htm', ...MARKUP];

/** ImageMagick coder for raster formats it reads/writes natively. */
export const IM_CODER: Record<string, string> = {
  png: 'PNG', jpg: 'JPEG', jpeg: 'JPEG', jpe: 'JPEG', jfif: 'JPEG', gif: 'GIF', bmp: 'BMP', tiff: 'TIFF', tif: 'TIFF',
  webp: 'WEBP', tga: 'TGA', pcx: 'PCX', ppm: 'PPM', ico: 'ICO', j2k: 'J2K', jp2: 'JP2', jpf: 'JP2', psd: 'PSD', psb: 'PSB', jxl: 'JXL',
};
export const RAW_EXTS = ['3fr', 'arw', 'cr2', 'cr3', 'crw', 'dcr', 'dng', 'erf', 'iiq', 'kdc', 'mos', 'mrw', 'nef', 'orf', 'pef', 'raf', 'raw', 'rw2'];

const directCache = new Map<string, Map<string, Via>>();
function directTargets(from: string): Map<string, Via> {
  let m = directCache.get(from);
  if (!m) directCache.set(from, (m = computeDirect(from)));
  return m;
}
function computeDirect(from: string): Map<string, Via> {
  const f = getFormat(from);
  const m = new Map<string, Via>();
  if (!f || !f.read) return m;
  const set = (list: string[], via: Via) => list.forEach((t) => { if (t !== from && !m.has(t)) m.set(t, via); });
  switch (f.kind) {
    case 'video': set(VIDEO_W, 'ffmpeg'); set(AUDIO_W, 'ffmpeg'); set(['gif'], 'ffmpeg'); break;
    case 'audio': set(AUDIO_W, 'ffmpeg'); break;
    case 'raster': set([...RASTER_W, 'pdf'], 'image'); break;
    case 'ps':
      set(['pdf'], 'gs');
      if (from === 'ps') set(['eps'], 'gs');
      set(RASTER_W, 'image');
      break;
    case 'pdf':
      set(['docx', 'odt', 'rtf', 'doc', 'html'], 'soffice-pdf');
      set(['txt'], 'pdftext');
      set(RASTER_W, 'image');
      set(['svg', 'svgz', 'eps', 'emf', 'wmf'], 'inkscape');
      set(EBOOK_W, 'calibre');
      break;
    case 'djvu': set(['pdf'], 'ddjvu'); set(RASTER_W, 'image'); break;
    case 'writer':
      set([...WRITER_W, 'pdf'], 'soffice');
      if (PANDOC_IN.includes(from)) set(MARKUP, 'pandoc');
      if (CALIBRE_DOCS.includes(from)) set(EBOOK_W, 'calibre');
      break;
    case 'markup': set([...MARKUP, 'html', 'docx', 'odt', 'txt', 'rtf', 'epub'], 'pandoc'); break;
    case 'ebook': set([...EBOOK_W, 'txt', 'pdf', 'docx', 'rtf'], 'calibre'); break;
    case 'slides': set([...SLIDES_W, 'pdf', 'png', 'jpg'], 'soffice'); break;
    case 'sheet': set([...SHEET_W, 'pdf', 'html'], 'soffice'); break;
    case 'vector': set(VECTOR_OUT, 'inkscape'); break;
    case 'draw': set(['pdf', 'svg', 'eps', 'emf', 'wmf', 'png'], 'soffice'); break;
    case 'font': set(FONT_W, 'font'); break;
  }
  return m;
}

/** Two-step routes: [intermediate, targets reachable through it]. */
function chains(from: string): [string, string[]][] {
  const f = getFormat(from);
  if (!f) return [];
  switch (f.kind) {
    case 'writer': return [['docx', [...MARKUP, ...EBOOK_W]], ['pdf', RASTER_W]];
    case 'markup': return [['docx', ['pdf', 'doc', 'docm', 'dot', 'dotx']], ['epub', EBOOK_W]];
    // Inkscape's EPS import needs a GUI dialog, so PostScript goes through a Ghostscript PDF first.
    case 'ps': return [['pdf', ['svg', 'svgz', 'emf', 'wmf']]];
    case 'slides': case 'vector': return [['png', RASTER_W]];
    case 'draw': return [['svg', ['svgz']], ['png', RASTER_W]];
    default: return [];
  }
}

const FF_ENC: Record<string, string[]> = {
  mp4: ['libx264', 'aac'], mov: ['libx264', 'aac'], mkv: ['libx264', 'aac'], m4v: ['libx264', 'aac'], '3gp': ['libx264', 'aac'],
  '3g2': ['libx264', 'aac'], flv: ['libx264', 'aac'], ts: ['libx264', 'aac'], mts: ['libx264', 'aac'], m2ts: ['libx264', 'aac'],
  webm: ['libvpx-vp9', 'libopus'], ogv: ['libtheora', 'libvorbis'], wmv: ['wmv2', 'wmav2'], avi: ['mpeg4', 'libmp3lame'],
  swf: ['flv', 'libmp3lame'], dv: ['dvvideo'], mpeg: ['mpeg2video', 'mp2'], mpg: ['mpeg2video', 'mp2'], vob: ['mpeg2video', 'mp2'],
  mxf: ['mpeg2video'], gif: ['gif'], mp3: ['libmp3lame'], m4a: ['aac'], aac: ['aac'], ogg: ['libvorbis'], oga: ['libvorbis'],
  opus: ['libopus'], flac: ['flac'], wma: ['wmav2'], wav: [], aiff: [],
};

function imageDecodeNeeds(from: string): string[] {
  if (from === 'heic' || from === 'heif') return ['heif'];
  if (from === 'avif') return ['im:r:AVIF|heif'];
  if (from === 'icns') return ['pillow'];
  if (RAW_EXTS.includes(from)) return ['dcraw', 'im:r:TIFF'];
  if (from === 'eps' || from === 'ps' || from === 'pdf') return ['gs'];
  if (from === 'djvu') return ['ddjvu', 'im:r:TIFF'];
  return IM_CODER[from] ? ['im:r:' + IM_CODER[from]] : ['never'];
}
function imageEncodeNeeds(to: string): string[] {
  if (to === 'avif') return ['im:w:PNG', 'ffenc:libaom-av1', 'ffmux:avif'];
  if (to === 'icns') return ['im:w:PNG', 'pillow'];
  if (to === 'pdf') return ['im:w:PDF'];
  return IM_CODER[to] ? ['im:w:' + IM_CODER[to]] : ['never'];
}

export function stepNeeds(s: Step): string[] {
  switch (s.via) {
    case 'ffmpeg': return ['ffmpeg', ...(FF_ENC[s.to] || []).map((e) => 'ffenc:' + e)];
    case 'image': return [...imageDecodeNeeds(s.from), ...imageEncodeNeeds(s.to)];
    case 'soffice': case 'soffice-pdf': return ['soffice'];
    case 'pandoc': return ['pandoc'];
    case 'calibre': return ['calibre'];
    case 'font': return [
      'fonttools',
      ...(s.from === 'woff2' ? ['woff2d|pybrotli'] : []),
      ...(s.to === 'woff2' ? ['woff2c|pybrotli'] : []),
    ];
    case 'inkscape': return ['inkscape'];
    case 'gs': return ['gs'];
    case 'pdftext': return ['pdftotext|gs'];
    case 'ddjvu': return ['ddjvu'];
  }
}

/** The steps (and capability tokens) needed to turn `from` into `to`, or null if impossible. */
export function routeFor(from: string, to: string): Route | null {
  from = (from || '').toLowerCase();
  to = (to || '').toLowerCase();
  const src = getFormat(from), dst = getFormat(to);
  if (!src?.read || !dst?.write || from === to) return null;
  const mk = (steps: Step[]): Route => ({ steps, needs: Array.from(new Set(steps.flatMap(stepNeeds))) });
  const direct = directTargets(from);
  const via = direct.get(to);
  if (via) return mk([{ via, from, to }]);
  for (const [mid, tos] of chains(from)) {
    if (!tos.includes(to)) continue;
    const v1 = direct.get(mid), v2 = directTargets(mid).get(to);
    if (v1 && v2) return mk([{ via: v1, from, to: mid }, { via: v2, from: mid, to }]);
  }
  return null;
}

export function hasNeeds(needs: string[], caps: Caps | Set<string>): boolean {
  const set = caps instanceof Set ? caps : new Set(caps.tokens);
  return needs.every((n) => n.split('|').some((alt) => set.has(alt)));
}

/** Formats `fromExt` can be converted to (optionally only those this server can do). */
export function targetsFor(fromExt: string, caps?: Caps | null): FormatDef[] {
  const from = (fromExt || '').toLowerCase();
  const set = caps ? new Set(caps.tokens) : null;
  const out: FormatDef[] = [];
  for (const f of FORMATS_) {
    if (!f.write) continue;
    const r = routeFor(from, f.ext);
    if (r && (!set || hasNeeds(r.needs, set))) out.push(f);
  }
  return out;
}

const MIME: Record<string, string> = {
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', mkv: 'video/x-matroska', webm: 'video/webm', avi: 'video/x-msvideo',
  wmv: 'video/x-ms-wmv', flv: 'video/x-flv', '3gp': 'video/3gpp', '3g2': 'video/3gpp2', mpeg: 'video/mpeg', mpg: 'video/mpeg',
  ts: 'video/mp2t', mts: 'video/mp2t', m2ts: 'video/mp2t', ogv: 'video/ogg', swf: 'application/x-shockwave-flash',
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/opus',
  flac: 'audio/flac', aiff: 'audio/aiff', wma: 'audio/x-ms-wma',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', jpe: 'image/jpeg', jfif: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  avif: 'image/avif', bmp: 'image/bmp', tiff: 'image/tiff', tif: 'image/tiff', ico: 'image/x-icon', icns: 'image/icns',
  jp2: 'image/jp2', j2k: 'image/jp2', jpf: 'image/jpx', jxl: 'image/jxl', svg: 'image/svg+xml', svgz: 'image/svg+xml',
  pdf: 'application/pdf', txt: 'text/plain; charset=utf-8', html: 'text/html; charset=utf-8', md: 'text/markdown; charset=utf-8',
  csv: 'text/csv; charset=utf-8', rtf: 'application/rtf', epub: 'application/epub+zip',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', doc: 'application/msword',
  odt: 'application/vnd.oasis.opendocument.text', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel', ods: 'application/vnd.oasis.opendocument.spreadsheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', ppt: 'application/vnd.ms-powerpoint',
  odp: 'application/vnd.oasis.opendocument.presentation', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2',
  eot: 'application/vnd.ms-fontobject',
};
export function mimeFor(ext: string): string {
  return MIME[ext] || 'application/octet-stream';
}
