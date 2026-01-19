# SnapSuite - Private Video Downloader

A clean, fast, and secure web application for downloading videos from YouTube, TikTok, and Instagram. Built for personal use with Basic Auth protection.

## Features

- **Multi-Platform Support**: Download from YouTube, TikTok, and Instagram
- **Real-time Validation**: URL validation before fetching
- **Multiple Formats**: Choose from various quality options and formats (MP4/MP3)
- **Video Preview**: Preview videos before downloading
- **Download History**: Track your last 20 downloads with localStorage
- **Secure**: Protected with Basic Authentication
- **Modular Architecture**: Easy to swap real extractors later
- **Premium UI**: Dark theme with platform-specific accent colors

## Tech Stack

- **Framework**: Next.js 13 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **UI Components**: shadcn/ui
- **Icons**: Lucide React
- **Notifications**: Sonner
- **Date Formatting**: date-fns

## Getting Started

### Prerequisites

- Node.js 18+ installed
- npm or yarn

### Installation

1. Clone or download this repository

2. Install dependencies:
```bash
npm install
```

3. Create a `.env.local` file in the root directory:
```bash
cp .env.example .env.local
```

4. (Optional) Set your password in `.env.local`:
```env
APP_PASSWORD=your_secure_password_here
```

If you leave `APP_PASSWORD` empty, the app will allow access without authentication (useful for development).

### Running the App

**Development Mode:**
```bash
npm run dev
```

The app will be available at [http://localhost:3000](http://localhost:3000)

**Production Build:**
```bash
npm run build
npm start
```

## Authentication

The app uses HTTP Basic Authentication:
- **Username**: `admin`
- **Password**: Value of `APP_PASSWORD` from `.env.local`

If no password is set, a warning will be logged and access will be allowed (for development convenience).

## Project Structure

```
/app
  /api
    /verify/route.ts      # URL validation endpoint
    /fetch/route.ts       # Fetch video metadata endpoint
    /download/route.ts    # Download proxy endpoint
  /page.tsx              # Main application page
  /layout.tsx            # Root layout with Toaster
  /globals.css           # Global styles

/components
  /tab-header.tsx        # Top navigation with tabs
  /url-input-card.tsx    # URL input and validation UI
  /video-meta.tsx        # Video metadata display
  /formats-list.tsx      # Video preview and format selection
  /history-drawer.tsx    # Download history sidebar
  /ui/*                  # shadcn/ui components

/lib
  /extractors
    /youtube.ts          # YouTube extractor (mock data)
    /tiktok.ts           # TikTok extractor (mock data)
    /instagram.ts        # Instagram extractor (mock data)
  /types.ts              # TypeScript interfaces
  /auth.ts               # Authentication utilities

/middleware.ts           # Basic Auth middleware
```

## Extractor Architecture

The app uses a modular extractor layer that currently returns **mock data**. Each extractor exports:

```typescript
interface Extractor {
  verifyUrl: (url: string) => VerifyResponse;
  fetchInfo: (url: string) => Promise<ExtractorResult>;
}
```

### Current Implementation (Mock Data)

The extractors in `/lib/extractors/` return realistic mock data for testing:
- Sample video titles and thumbnails from Pexels
- Sample preview videos from public sources
- Simulated format options with quality levels

### Plugging in Real Extractors

To integrate real video extraction:

1. **Choose your implementation approach:**
   - Use a library like `ytdl-core` for YouTube
   - Use external APIs (RapidAPI, etc.)
   - Implement custom scraping (consider legal/ToS implications)

2. **Update the extractor files:**
   - Replace mock logic in `/lib/extractors/youtube.ts`
   - Replace mock logic in `/lib/extractors/tiktok.ts`
   - Replace mock logic in `/lib/extractors/instagram.ts`

3. **Keep the same interface:**
   - Maintain the same return types
   - The API routes will work automatically

4. **Example for YouTube (pseudo-code):**
```typescript
import ytdl from 'ytdl-core';

export const youtubeExtractor: Extractor = {
  verifyUrl: (url: string) => {
    return { valid: ytdl.validateURL(url) };
  },

  fetchInfo: async (url: string) => {
    const info = await ytdl.getInfo(url);
    return {
      title: info.videoDetails.title,
      thumbnail: info.videoDetails.thumbnails[0].url,
      previewUrl: /* first format URL */,
      formats: info.formats.map(/* transform to VideoFormat */)
    };
  }
};
```

## Color Scheme

Each platform has its own accent color:
- **YouTube (SnapYT)**: Red `#FF0000`
- **TikTok (SnapTik)**: Cyan `#25F4EE` / Pink `#FE2C55`
- **Instagram (SnapInsta)**: Purple/Orange gradient `#833AB4`, `#FD1D1D`, `#FCAF45`

Background: Dark gradient from `#0B0F19`

## Features in Detail

### URL Validation
- Real-time validation on blur and submit
- Platform-specific URL patterns
- Friendly error messages

### History
- Stores last 20 successful fetches
- Persisted in localStorage
- Clickable items to re-fetch
- Clear all option

### Download Proxy
- All downloads go through `/api/download`
- Proper Content-Disposition headers
- Streams directly to client

### Tab State
- Tab selection stored in URL query params (`?tab=yt|tt|ig`)
- Preserved on page reload

## Development Notes

- The middleware protects ALL routes with Basic Auth
- Mock extractors include realistic delays (700-900ms) for UX testing
- Download endpoint currently proxies a sample video
- History is client-side only (localStorage)

## Security Considerations

- Basic Auth is simple but effective for personal use
- For production, consider OAuth or more robust authentication
- Be aware of legal implications when implementing real extractors
- Respect platform Terms of Service
- Rate limiting is not implemented (add if needed)

## Deployment

### Vercel (Recommended)
```bash
vercel
```

Set `APP_PASSWORD` in Vercel environment variables.

### Other Platforms
- Ensure Node.js 18+ runtime
- Set environment variables
- Build and start the app

## License

Private tool for personal use only.

## Contributing

This is a personal project, but feel free to fork and modify for your own use.

## Troubleshooting

**Authentication loop?**
- Clear browser cache/cookies
- Check `APP_PASSWORD` is set correctly
- Try incognito mode

**Videos not loading?**
- Check browser console for errors
- Verify network requests in DevTools
- Ensure extractors are returning valid data

**Type errors?**
- Run `npm run typecheck`
- Ensure all dependencies are installed

## Future Enhancements

- [ ] Add real extractor implementations
- [ ] Server-side history with database
- [ ] Batch download support
- [ ] Playlist support
- [ ] Download queue
- [ ] Progress indicators for downloads
- [ ] Custom quality selector
- [ ] Subtitle download
- [ ] Dark/light theme toggle
