# Snapsuite → SaaS plan

Source of ideas: delphi.tools (~105 tools). We build our own versions; we copy no code.
✅ = Snapsuite already has it · 🆕 = worth adding · ✖ = skip (niche)

## Social / Creator
- 🆕 Matte generator (non-square → square with blur/colour bg)
- 🆕 Carousel scroll splitter (one wide image → IG carousel slides)
- 🆕 Social cropper (IG / TikTok / YT presets)
- 🆕 Watermarker (logo/text on images, batch)
- ✅ Auto captions, Transcript, WhatsApp link, Video downloader

## Images
- ✅ Compressor, Converter, BG remover, AI upscale, OCR, Resize
- 🆕 Metadata (EXIF/GPS) stripper
- 🆕 Image splitter (tiles) + Image stitcher (combine)
- 🆕 Favicon generator
- 🆕 Paste-to-download, Base64 encoder
- 🆕 Image diff (compare two)
- ✖ Ditherer, masker, de-skewer, tracer, placeholder

## Audio & Video
- ✅ Trim, compress, mute, 9:16, thumbnail, burn subtitles
- 🆕 Audio extractor (video → mp3)
- 🆕 Audio trimmer + fade, Audio normaliser (loudness)
- 🆕 Video → GIF
- 🆕 Frame extractor / contact sheet
- 🆕 Screen recorder, Voice recorder (browser)
- 🆕 Subtitle converter / shift timing (SRT↔VTT)
- 🆕 Waveform image (for audiograms)
- ✖ Timecode calculator

## PDF
- ✅ PDF organiser (merge/split), Letterhead PDF
- 🆕 Images → PDF, PDF → images
- 🆕 Rotate & crop, Page numbers / stamp
- 🆕 PDF compressor
- ✖ Preflight, print/zine imposer, riso

## Text / Dev
- 🆕 Word counter, Text diff
- 🆕 JSON formatter, Regex tester, UUID, JWT decoder
- 🆕 Cron builder, Meta tag / OG preview
- 🆕 Encoding + hash (Base64, URL, SHA)
- 🆕 Markdown → Word/HTML converter
- ✖ Font tools, glyph browser, Unicode inspector

## Colour
- ✅ Colour picker
- 🆕 Palette from image, Contrast checker, Gradient maker
- ✖ Colour-blind sim, Tailwind shades, harmony

## Other
- ✅ Password, QR, unit converter, calculators
- 🆕 Barcode generator, File encrypt/decrypt
- 🆕 Scientific calculator, Timezone / timestamp tool
- ✖ Morse, Braille, IPA, NATO, Shavian, ciphers

## SaaS shell (rework)
1. Upgrade Next 13 → 15, clean folder per tool (`/tools/[slug]`), real URLs.
2. Auth: email + password and Google login, sessions, protected dashboard.
3. Database (Postgres + Prisma): users, favourites, recent tools, saved settings
   (e.g. the letterhead lives in your account, not the browser).
4. Dashboard: sidebar by category, Ctrl+K search, favourites, recent, usage.
5. Heavy jobs (whisper, ffmpeg, yt-dlp) on the server with limits per user.
6. Later (only if public): plans/billing, rate limits, admin page.

Phases: shell + auth → port current tools → new tools in batches of ~10.
