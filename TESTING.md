# SnapSuite - Testing Guide

Complete testing checklist to verify all functionality works correctly.

## Quick Test (5 minutes)

```bash
# 1. Install and build
npm install
npm run build

# 2. Start development server
npm run dev

# 3. Open http://localhost:3000
# 4. Test basic flow on each platform
```

## Comprehensive Test Suite

### 1. Authentication Tests

**Without Password (Dev Mode)**
```bash
# .env.local should have:
APP_PASSWORD=

# Expected: Access without credentials
# Expected: Warning in console
```

**With Password**
```bash
# .env.local should have:
APP_PASSWORD=testpass123

# Test Cases:
✓ No credentials → 401 Unauthorized
✓ Wrong username → 401 Unauthorized
✓ Wrong password → 401 Unauthorized
✓ Correct credentials (admin:testpass123) → 200 OK
✓ Cancel auth dialog → 401 Unauthorized
```

### 2. URL Validation Tests

**YouTube (SnapYT)**
```
Valid URLs:
✓ https://www.youtube.com/watch?v=dQw4w9WgXcQ
✓ https://youtu.be/dQw4w9WgXcQ
✓ https://www.youtube.com/shorts/abc123
✓ https://m.youtube.com/watch?v=dQw4w9WgXcQ

Invalid URLs:
✗ https://youtube.com (no video ID)
✗ https://www.youtube.com/channel/123 (not a video)
✗ https://vimeo.com/123 (wrong platform)
✗ not-a-url (invalid format)
```

**TikTok (SnapTik)**
```
Valid URLs:
✓ https://www.tiktok.com/@username/video/1234567890
✓ https://vm.tiktok.com/abc123 (short link)
✓ https://m.tiktok.com/@user/video/123

Invalid URLs:
✗ https://tiktok.com (no video)
✗ https://tiktok.com/@username (profile, not video)
✗ https://youtube.com/watch?v=123 (wrong platform)
```

**Instagram (SnapInsta)**
```
Valid URLs:
✓ https://www.instagram.com/reel/ABC123/
✓ https://www.instagram.com/p/DEF456/
✓ https://www.instagram.com/tv/GHI789/
✓ https://instagram.com/reel/ABC123

Invalid URLs:
✗ https://instagram.com (no post)
✗ https://instagram.com/username (profile, not post)
✗ https://youtube.com/watch?v=123 (wrong platform)
```

### 3. UI/UX Tests

**Tab Switching**
- [ ] Click SnapYT → Active state shows red accent
- [ ] Click SnapTik → Active state shows cyan accent
- [ ] Click SnapInsta → Active state shows purple accent
- [ ] URL updates to ?tab=yt|tt|ig
- [ ] Refresh page preserves tab state
- [ ] Input placeholder changes per tab
- [ ] Validation clears when switching tabs

**URL Input Card**
- [ ] Placeholder text matches platform
- [ ] Input accepts paste
- [ ] Input validates on blur (optional)
- [ ] Submit button disabled when empty
- [ ] Loading state shows spinner
- [ ] Valid URL shows green checkmark + message
- [ ] Invalid URL shows red X + error reason
- [ ] Error messages are user-friendly

**Video Metadata**
- [ ] Thumbnail loads correctly
- [ ] Title displays properly (line clamp 2)
- [ ] Platform badge shows correct color
- [ ] URL truncates with ellipsis

**Video Preview**
- [ ] Video player loads
- [ ] Controls are functional (play/pause/volume)
- [ ] Aspect ratio maintained
- [ ] Fullscreen works

**Formats List**
- [ ] All formats display
- [ ] Quality labels clear
- [ ] File type indicators (mp4/mp3)
- [ ] Size estimates shown
- [ ] Icons correct (video/audio)
- [ ] Download buttons functional
- [ ] Loading state during download
- [ ] Multiple simultaneous downloads prevented

**History Drawer**
- [ ] Opens on "History" button click
- [ ] Shows last entries (max 20)
- [ ] Entries sorted newest first
- [ ] Platform badges colored correctly
- [ ] Timestamps show relative time
- [ ] Click entry re-fetches video
- [ ] Click entry switches tabs if needed
- [ ] "Clear All" removes all entries
- [ ] Empty state shows when no history
- [ ] Drawer closes on backdrop click

### 4. Functionality Tests

**Verification Flow**
```bash
# Test API endpoint directly
curl -X POST http://localhost:3000/api/verify \
  -H "Content-Type: application/json" \
  -d '{"platform":"yt","url":"https://youtube.com/watch?v=test"}'

Expected Response:
{
  "valid": true
}
# or
{
  "valid": false,
  "reason": "..."
}
```

**Fetch Flow**
```bash
curl -X POST http://localhost:3000/api/fetch \
  -H "Content-Type: application/json" \
  -d '{"platform":"yt","url":"https://youtube.com/watch?v=test"}'

Expected Response:
{
  "platform": "yt",
  "url": "...",
  "title": "...",
  "thumbnail": "...",
  "previewUrl": "...",
  "formats": [...]
}
```

**Download Flow**
```bash
curl -I http://localhost:3000/api/download?id=test&url=test

Expected Headers:
Content-Type: video/mp4
Content-Disposition: attachment; filename="..."
```

### 5. State Management Tests

**localStorage History**
- [ ] History persists on page reload
- [ ] Max 20 items enforced
- [ ] Duplicates removed (same URL)
- [ ] Newest items first
- [ ] Clear all works
- [ ] Survives tab changes

**URL Query State**
- [ ] ?tab=yt loads YouTube tab
- [ ] ?tab=tt loads TikTok tab
- [ ] ?tab=ig loads Instagram tab
- [ ] Invalid tab defaults to yt
- [ ] Back/forward buttons work

### 6. Toast Notifications

Expected Toasts:
- [ ] "Invalid URL" on validation failure
- [ ] "Video loaded successfully!" on fetch success
- [ ] "Download started..." on download begin
- [ ] "Download completed!" on download success
- [ ] "Download failed" on download error
- [ ] "History cleared" on clear all

### 7. Responsive Design Tests

**Desktop (1920x1080)**
- [ ] Header spans full width
- [ ] Card centered with max-width
- [ ] All elements visible
- [ ] No horizontal scroll

**Tablet (768x1024)**
- [ ] Tab buttons readable
- [ ] Card adjusts width
- [ ] Video player responsive
- [ ] History drawer full height

**Mobile (375x667)**
- [ ] Header stacks properly
- [ ] Tab buttons accessible
- [ ] Input full width
- [ ] Format list scrollable
- [ ] History drawer full width

### 8. Performance Tests

**Load Time**
- [ ] Initial load < 2 seconds
- [ ] Tab switch instant
- [ ] Validation < 100ms
- [ ] Mock fetch 700-900ms (as designed)
- [ ] Download starts immediately

**Bundle Size**
```bash
npm run build

Expected:
First Load JS: ~119 KB
Page size: ~32 KB
```

### 9. Error Handling Tests

**Network Errors**
- [ ] API down → User-friendly error
- [ ] Timeout → Appropriate message
- [ ] 500 error → Graceful handling

**Invalid Input**
- [ ] Empty URL → Button disabled
- [ ] Malformed URL → Validation fails
- [ ] Wrong platform URL → Clear error

**Edge Cases**
- [ ] Very long video title → Truncated
- [ ] No internet → Clear error message
- [ ] Concurrent requests → Handled properly

### 10. Security Tests

**Basic Auth**
```bash
# Test without credentials
curl -I http://localhost:3000
# Expected: 401 + WWW-Authenticate header

# Test with wrong credentials
curl -I -u admin:wrong http://localhost:3000
# Expected: 401

# Test with correct credentials
curl -I -u admin:correct http://localhost:3000
# Expected: 200
```

**XSS Protection**
- [ ] Script in URL → Escaped
- [ ] HTML in title → Escaped
- [ ] No console errors about unsafe content

### 11. Browser Compatibility

Test in:
- [ ] Chrome (latest)
- [ ] Firefox (latest)
- [ ] Safari (latest)
- [ ] Edge (latest)
- [ ] Mobile Safari (iOS)
- [ ] Chrome Mobile (Android)

### 12. Accessibility Tests

- [ ] Keyboard navigation works
- [ ] Tab key cycles through elements
- [ ] Enter submits form
- [ ] Escape closes drawer
- [ ] Focus visible on inputs
- [ ] ARIA labels present

## Automated Testing (Future)

### Unit Tests
```typescript
// Example: lib/extractors/youtube.test.ts
describe('YouTube Extractor', () => {
  it('validates YouTube URLs', () => {
    expect(youtubeExtractor.verifyUrl('https://youtube.com/watch?v=123'))
      .toEqual({ valid: true });
  });

  it('rejects invalid URLs', () => {
    expect(youtubeExtractor.verifyUrl('https://vimeo.com/123'))
      .toEqual({ valid: false, reason: expect.any(String) });
  });
});
```

### Integration Tests
```typescript
// Example: app/api/verify/route.test.ts
describe('POST /api/verify', () => {
  it('returns validation result', async () => {
    const res = await POST({
      json: () => ({ platform: 'yt', url: 'https://youtube.com/watch?v=123' })
    });
    expect(res.status).toBe(200);
  });
});
```

### E2E Tests (Playwright)
```typescript
// Example: e2e/download-flow.test.ts
test('complete download flow', async ({ page }) => {
  await page.goto('http://localhost:3000');
  await page.fill('input[type="url"]', 'https://youtube.com/watch?v=123');
  await page.click('button:has-text("Verify")');
  await expect(page.locator('video')).toBeVisible();
  await page.click('button:has-text("Download")');
  // Assert download started
});
```

## Test Checklist Summary

Before deploying to production:
- [ ] All authentication tests pass
- [ ] All platform URL validations pass
- [ ] UI components render correctly
- [ ] State management works
- [ ] Notifications appear properly
- [ ] Responsive on all sizes
- [ ] Performance within targets
- [ ] Error handling graceful
- [ ] Security measures active
- [ ] Cross-browser compatible
- [ ] Build completes successfully
- [ ] No console errors

## Reporting Issues

When reporting bugs, include:
1. Steps to reproduce
2. Expected behavior
3. Actual behavior
4. Browser/OS
5. Console errors
6. Network tab screenshots

---

Happy testing! Run through this checklist before each release.
