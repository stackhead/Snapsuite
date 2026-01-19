# SnapSuite - Deployment Guide

Complete guide for deploying SnapSuite to production.

## Pre-Deployment Checklist

- [ ] Set strong `APP_PASSWORD` value
- [ ] Test build locally: `npm run build`
- [ ] Test production mode: `npm start`
- [ ] Verify authentication works
- [ ] Review all extractors for production readiness
- [ ] Check environment variables

## Deployment Options

### Option 1: Vercel (Recommended)

**Why Vercel?**
- Native Next.js support
- Zero configuration
- Automatic HTTPS
- Global CDN
- Free tier available

**Steps:**

1. **Install Vercel CLI**
```bash
npm i -g vercel
```

2. **Login to Vercel**
```bash
vercel login
```

3. **Deploy**
```bash
vercel
```

4. **Set Environment Variables**
```bash
vercel env add APP_PASSWORD production
# Enter your password when prompted
```

5. **Deploy to Production**
```bash
vercel --prod
```

**Alternative: GitHub Integration**
1. Push code to GitHub
2. Visit [vercel.com](https://vercel.com)
3. Import your repository
4. Add `APP_PASSWORD` in Environment Variables
5. Deploy

### Option 2: Netlify

**Steps:**

1. **Install Netlify CLI**
```bash
npm i -g netlify-cli
```

2. **Login**
```bash
netlify login
```

3. **Deploy**
```bash
netlify deploy --prod
```

4. **Set Environment Variables**
- Go to Site Settings → Environment Variables
- Add `APP_PASSWORD`

### Option 3: Docker

**Dockerfile** (create this file):
```dockerfile
FROM node:18-alpine AS base

# Install dependencies
FROM base AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

# Build app
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# Production image
FROM base AS runner
WORKDIR /app

ENV NODE_ENV production

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

ENV PORT 3000

CMD ["node", "server.js"]
```

**Update next.config.js**:
```javascript
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: { unoptimized: true },
  output: 'standalone', // Add this line
};

module.exports = nextConfig;
```

**Build and Run:**
```bash
docker build -t snapsuite .
docker run -p 3000:3000 -e APP_PASSWORD=your_password snapsuite
```

### Option 4: VPS (Ubuntu/Debian)

**Steps:**

1. **Install Node.js**
```bash
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs
```

2. **Clone and Setup**
```bash
git clone <your-repo>
cd snapsuite
npm install
npm run build
```

3. **Set Environment Variables**
```bash
echo "APP_PASSWORD=your_password" > .env.local
```

4. **Install PM2**
```bash
npm install -g pm2
```

5. **Start with PM2**
```bash
pm2 start npm --name "snapsuite" -- start
pm2 save
pm2 startup
```

6. **Setup Nginx (Optional)**
```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

## Environment Variables

Required for production:
```env
APP_PASSWORD=your_secure_password_here
```

Optional:
```env
NODE_ENV=production
PORT=3000
```

## Security Best Practices

1. **Strong Password**
   - Use at least 16 characters
   - Mix uppercase, lowercase, numbers, symbols
   - Consider using a password generator

2. **HTTPS**
   - Always use HTTPS in production
   - Most platforms (Vercel, Netlify) provide this automatically
   - For VPS, use Let's Encrypt with Certbot

3. **Rate Limiting** (Optional)
   - Add rate limiting middleware if public-facing
   - Example: `express-rate-limit`

4. **Secrets Management**
   - Never commit `.env.local` to git
   - Use platform secret management
   - Rotate passwords regularly

## Post-Deployment Testing

1. **Test Authentication**
```bash
curl -I https://your-domain.com
# Should return 401 Unauthorized

curl -u admin:your_password https://your-domain.com
# Should return 200 OK
```

2. **Test API Endpoints**
```bash
# Verify endpoint
curl -X POST https://your-domain.com/api/verify \
  -u admin:your_password \
  -H "Content-Type: application/json" \
  -d '{"platform":"yt","url":"https://youtube.com/watch?v=test"}'
```

3. **Test in Browser**
- Visit your domain
- Enter credentials when prompted
- Test each platform tab
- Verify history works
- Test downloads

## Monitoring

### Vercel
- Built-in analytics dashboard
- Real-time logs
- Performance metrics

### Self-Hosted
Install monitoring:
```bash
pm2 install pm2-logrotate
pm2 logs snapsuite
```

## Troubleshooting

**Authentication not working?**
- Verify `APP_PASSWORD` is set correctly
- Check environment variables on platform
- Clear browser cache/cookies

**Build failures?**
```bash
# Clean and rebuild
rm -rf .next node_modules
npm install
npm run build
```

**Memory issues?**
```bash
# Increase Node memory (if needed)
NODE_OPTIONS="--max-old-space-size=4096" npm run build
```

**Port already in use?**
```bash
# Change port
PORT=3001 npm start
```

## Scaling Considerations

### For High Traffic

1. **Add Rate Limiting**
```typescript
// middleware.ts
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});
```

2. **Use CDN**
- Vercel/Netlify include CDN automatically
- For self-hosted, use Cloudflare

3. **Cache API Responses**
- Implement Redis caching
- Cache video metadata

4. **Load Balancing**
- Use multiple instances
- Configure load balancer (Nginx, HAProxy)

## Backup & Maintenance

**Automatic Backups:**
```bash
# Backup script (cron daily)
#!/bin/bash
DATE=$(date +%Y%m%d)
tar -czf backup-$DATE.tar.gz .next public
```

**Updates:**
```bash
# Update dependencies
npm update
npm audit fix

# Rebuild
npm run build

# Restart
pm2 restart snapsuite
```

## Domain Configuration

**Using Custom Domain:**

1. **Vercel/Netlify**
   - Add domain in platform dashboard
   - Update DNS records as instructed
   - SSL certificate auto-provisioned

2. **Self-Hosted**
   - Point A record to server IP
   - Configure Nginx/Apache
   - Install SSL with Certbot:
```bash
sudo certbot --nginx -d your-domain.com
```

## Rollback Plan

If deployment fails:

**Vercel:**
```bash
vercel rollback
```

**PM2:**
```bash
git checkout previous-commit
npm install
npm run build
pm2 restart snapsuite
```

## Cost Estimates

| Platform | Free Tier | Paid Plans |
|----------|-----------|------------|
| Vercel | 100GB bandwidth | $20/mo+ |
| Netlify | 100GB bandwidth | $19/mo+ |
| DigitalOcean | N/A | $5/mo+ |
| AWS EC2 | 12mo free tier | Varies |

## Support

For deployment issues:
1. Check platform-specific docs
2. Review logs for errors
3. Test locally first
4. Verify environment variables

---

Ready to deploy! Choose your platform and follow the steps above.
