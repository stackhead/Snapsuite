# SnapSuite - Project Summary

## Overview
A private, secure video downloader web application supporting YouTube, TikTok, and Instagram with a premium dark UI and platform-specific theming.

## Technology Stack
- **Framework**: Next.js 13 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **UI Library**: shadcn/ui
- **Icons**: Lucide React
- **Notifications**: Sonner
- **Date Formatting**: date-fns
- **Authentication**: HTTP Basic Auth

## Key Features
1. Multi-platform support (YouTube, TikTok, Instagram)
2. URL validation with friendly error messages
3. Video preview with HTML5 player
4. Multiple format options (quality/type selection)
5. Download history (localStorage, last 20 items)
6. Basic Auth password protection
7. Platform-specific color theming
8. Responsive design
9. Toast notifications for user feedback

## Architecture

### Frontend (Client-Side)
```
/app/page.tsx - Main dashboard with tab switching
/components/
  ├── tab-header.tsx - Navigation with platform tabs
  ├── url-input-card.tsx - URL input and validation UI
  ├── video-meta.tsx - Video metadata display
  ├── formats-list.tsx - Video preview + format selection
  └── history-drawer.tsx - Download history sidebar
```

### Backend (API Routes)
```
/app/api/
  ├── verify/route.ts - POST - URL validation
  ├── fetch/route.ts - POST - Fetch video metadata
  └── download/route.ts - GET - Download proxy
```

### Extractor Layer (Modular)
```
/lib/extractors/
  ├── youtube.ts - YouTube URL validation + info fetching
  ├── tiktok.ts - TikTok URL validation + info fetching
  └── instagram.ts - Instagram URL validation + info fetching
```

Each extractor implements:
```typescript
interface Extractor {
  verifyUrl: (url: string) => VerifyResponse;
  fetchInfo: (url: string) => Promise<ExtractorResult>;
}
```

### Type System
```
/lib/types.ts - Centralized TypeScript interfaces
```

### Authentication
```
/lib/auth.ts - Auth utilities
/middleware.ts - Basic Auth middleware (protects all routes)
```

## Data Flow

1. **User enters URL** → `UrlInputCard` component
2. **Submit** → POST `/api/verify` → Extractor validates
3. **If valid** → POST `/api/fetch` → Extractor returns metadata
4. **Display** → `VideoMeta` + `FormatsList` components
5. **Download** → GET `/api/download` → Proxy streams file
6. **History** → Saved to localStorage → Displayed in drawer

## Security Model

### Basic Authentication
- Username: `admin`
- Password: `APP_PASSWORD` environment variable
- Applied via middleware to ALL routes
- Development mode: Empty password allows access (with warning)

### Data Privacy
- No external tracking
- No analytics
- History stored locally (localStorage only)
- No server-side data persistence

## Platform Theming

| Platform | Color | Accent RGB | Badge Class |
|----------|-------|-----------|-------------|
| YouTube | Red | rgb(255, 0, 0) | bg-red-500/20 |
| TikTok | Cyan/Pink | rgb(37, 244, 238) | bg-cyan-500/20 |
| Instagram | Purple | rgb(131, 58, 180) | bg-purple-500/20 |

Background: Dark gradient (#0B0F19 → #0F1419)

## Current Implementation Status

### Working (Mock Data)
- All UI components
- Tab switching with URL state
- URL validation
- History management
- Download flow
- Toast notifications
- Basic Auth protection
- Responsive design

### Mock Extractors
Currently return realistic sample data:
- Sample videos from public CDN
- Sample thumbnails from Pexels
- Simulated formats with quality options
- Realistic delays (700-900ms)

### Ready for Real Extractors
The modular architecture allows easy swapping:
1. Replace `/lib/extractors/*.ts` implementations
2. Keep same interface/return types
3. Everything else works automatically

## File Organization

```
snapsuite/
├── app/
│   ├── api/
│   │   ├── verify/route.ts (258 lines)
│   │   ├── fetch/route.ts (289 lines)
│   │   └── download/route.ts (312 lines)
│   ├── page.tsx (169 lines) - Main dashboard
│   ├── layout.tsx (26 lines) - Root layout
│   └── globals.css - Tailwind base + theme
├── components/
│   ├── tab-header.tsx (71 lines)
│   ├── url-input-card.tsx (98 lines)
│   ├── video-meta.tsx (55 lines)
│   ├── formats-list.tsx (128 lines)
│   ├── history-drawer.tsx (107 lines)
│   └── ui/ - shadcn components
├── lib/
│   ├── extractors/
│   │   ├── youtube.ts (88 lines)
│   │   ├── tiktok.ts (81 lines)
│   │   └── instagram.ts (75 lines)
│   ├── types.ts (45 lines) - TypeScript interfaces
│   ├── auth.ts (29 lines) - Auth utilities
│   └── platform-config.ts (26 lines) - Platform configs
├── middleware.ts (20 lines) - Basic Auth
├── .env.local - Environment variables
├── .env.example - Example env file
├── README.md - Full documentation
├── QUICKSTART.md - Quick start guide
└── PROJECT_SUMMARY.md - This file
```

## Performance Characteristics

- **Bundle Size**: ~119 KB First Load JS
- **Build Time**: ~10-15 seconds
- **Mock Fetch Time**: 700-900ms (simulated)
- **Static Generation**: Page uses client-side rendering
- **Middleware Overhead**: Minimal (~26 KB)

## Browser Support
- Modern browsers with ES6+ support
- Chrome/Edge (recommended)
- Firefox
- Safari
- Mobile browsers

## Development Workflow

```bash
# Install
npm install

# Develop
npm run dev

# Type check
npm run typecheck

# Build
npm run build

# Production
npm start
```

## Deployment Checklist

1. Set `APP_PASSWORD` in production environment
2. Build and test: `npm run build && npm start`
3. Verify authentication works
4. Deploy to platform (Vercel recommended)
5. Set environment variables on platform
6. Test in production mode

## Extension Points

### Easy to Add
- More platforms (add extractor in `/lib/extractors/`)
- Additional formats (modify extractor return)
- Theme customization (update Tailwind config)
- More history items (change `MAX_HISTORY` constant)

### Moderate Complexity
- Server-side history (add database)
- User accounts (upgrade auth system)
- Download queue (add state management)
- Progress tracking (add WebSocket/polling)

### Requires Refactoring
- Real-time collaborative downloads
- Admin dashboard
- Analytics/metrics
- CDN integration

## Known Limitations

1. **No real extractors** - Currently uses mock data
2. **No rate limiting** - Could be added in middleware
3. **localStorage only** - History not persistent across devices
4. **Basic Auth only** - Simple but effective for personal use
5. **No download progress** - Downloads happen in one shot
6. **No batch downloads** - One video at a time

## Troubleshooting Guide

| Issue | Solution |
|-------|----------|
| Auth loop | Clear cookies, verify APP_PASSWORD |
| Build errors | Run `npm run typecheck` |
| Port in use | Use `PORT=3001 npm run dev` |
| Types not found | Run `npm install` again |
| Videos not loading | Check browser console + network tab |

## License & Usage
Private tool for personal use only. Respect platform Terms of Service when implementing real extractors.

## Version
1.0.0 - Initial Release (Mock Extractors)

---

For questions or issues, review the inline code comments or check README.md for detailed documentation.
