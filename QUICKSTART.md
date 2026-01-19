# SnapSuite Quick Start

Get up and running in 3 minutes!

## Step 1: Install Dependencies

```bash
npm install
```

## Step 2: Set Up Environment (Optional)

For development without authentication:
```bash
# Already created - no changes needed!
# .env.local has APP_PASSWORD empty by default
```

For production with password protection:
```bash
# Edit .env.local and set:
APP_PASSWORD=your_secure_password
```

## Step 3: Run the App

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## First Use

1. **Select a platform tab**: SnapYT, SnapTik, or SnapInsta
2. **Paste a URL** (try these examples):
   - YouTube: `https://www.youtube.com/watch?v=dQw4w9WgXcQ`
   - TikTok: `https://www.tiktok.com/@user/video/123456`
   - Instagram: `https://www.instagram.com/reel/ABC123/`
3. **Click Verify** - The app will validate and fetch video info
4. **Preview** the video in the embedded player
5. **Download** your preferred format

## Using with Authentication

If you set `APP_PASSWORD` in `.env.local`:

1. Browser will prompt for login
2. Username: `admin`
3. Password: Your `APP_PASSWORD` value

## Features to Try

- **History**: Click the "History" button to see your downloads
- **Tab switching**: Each platform has its own color theme
- **Multiple formats**: Choose from different quality options
- **Toast notifications**: Get feedback on all actions

## Current Status (Mock Data)

The app currently uses **mock extractors** that return sample data. All functionality works, but:
- Videos are sample files from public sources
- Metadata is simulated
- Ready for you to plug in real extractors!

See **README.md** for details on implementing real extractors.

## Troubleshooting

**Port 3000 already in use?**
```bash
# Use a different port
PORT=3001 npm run dev
```

**Type errors?**
```bash
npm run typecheck
```

**Build for production:**
```bash
npm run build
npm start
```

## What's Next?

1. Read **README.md** for full documentation
2. Check `/lib/extractors/` for extractor architecture
3. Implement real extractors for your needs
4. Enjoy your private video downloader!

---

Need help? Check the README.md or review the code comments.
