# Deploying YT Stream Studio on Hostinger VPS (Ubuntu — No Docker)

This guide runs **Next.js (`web`)**, the **FFmpeg/yt-dlp worker (`worker`)**, and **PostgreSQL** directly on your Hostinger Ubuntu VPS using **PM2** and **Nginx**.

## 1. Install System Packages (Node 22, Postgres, FFmpeg, yt-dlp, PM2, Nginx)
```bash
ssh root@YOUR_VPS_IP
apt update && apt upgrade -y
apt install -y curl git ffmpeg fonts-noto python3 python3-pip postgresql postgresql-contrib nginx certbot python3-certbot-nginx

# Install Node.js 22 LTS
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs

# Install yt-dlp & PM2
pip3 install --break-system-packages yt-dlp
npm install -g pm2

# Verify FFmpeg supports zmq & drawtext (needed for Live Bottom Ticker Control)
ffmpeg -filters | grep -E "zmq|drawtext"
```

## 2. Create PostgreSQL Database & User
```bash
sudo -u postgres psql
```
Inside `psql`:
```sql
CREATE USER yt_user WITH PASSWORD 'replace_with_strong_password';
CREATE DATABASE yt_streamer OWNER yt_user;
\q
```

## 3. Upload / Clone Project & Configure Env
```bash
mkdir -p /opt/yt-stream
cd /opt/yt-stream
# Clone your repo or upload project files here
```

Generate three secrets:
```bash
openssl rand -hex 32   # WORKER_SECRET
openssl rand -hex 32   # STREAM_KEY_ENCRYPTION_SECRET
openssl rand -hex 32   # AUTH_SESSION_SECRET
```

Create `web/.env`:
```env
DATABASE_URL="postgresql://yt_user:replace_with_strong_password@localhost:5432/yt_streamer?schema=public"
WORKER_URL="http://127.0.0.1:4000"
WORKER_SECRET="PASTE_WORKER_SECRET"
STREAM_KEY_ENCRYPTION_SECRET="PASTE_ENCRYPTION_SECRET"
AUTH_SESSION_SECRET="PASTE_AUTH_SESSION_SECRET"
ADMIN_EMAIL="techamitjha@gmail.com"
AUTH_DEV_SHOW_OTP="false"
SMTP_HOST="smtp.hostinger.com"
SMTP_PORT="465"
SMTP_SECURE="true"
SMTP_USER="noreply@yourdomain.com"
SMTP_PASS="your_email_password"
SMTP_FROM="YT Stream Studio <noreply@yourdomain.com>"
UPI_ID="yourname@upi"
UPI_MERCHANT_NAME="YT Stream Studio"
PAYPAL_ME_URL="https://www.paypal.com/paypalme/yourhandle"
```

Create `worker/.env`:
```env
PORT=4000
DATABASE_URL="postgresql://yt_user:replace_with_strong_password@localhost:5432/yt_streamer?schema=public"
WORKER_SECRET="PASTE_WORKER_SECRET"
STREAM_KEY_ENCRYPTION_SECRET="PASTE_ENCRYPTION_SECRET"
TEMP_MEDIA_DIR="/opt/yt-stream/worker/tmp-media"
# Tuned for Hostinger KVM 4 (4 vCPU, 16 GB RAM, 16 TB/mo) with zero-reencode stream-copy:
MAX_CONCURRENT_STREAMS=20
MAX_CONCURRENT_PREPARES=2
PREPARE_FFMPEG_THREADS=2
MIN_FREE_DISK_GB=2
YT_DLP_BIN="yt-dlp"
# Optional: path to Netscape cookies.txt if YouTube asks for bot verification on VPS IP
YT_DLP_COOKIES_FILE=""
FFMPEG_BIN="ffmpeg"
BLOCKED_KEYWORDS=""
```

## 4. Install Dependencies, Push Schema & Build
```bash
cd /opt/yt-stream/web
npm ci
npx prisma generate
npx prisma db push
npm run build

cd /opt/yt-stream/worker
npm ci
npm run build
```

## 5. Start Both Services with PM2
```bash
cd /opt/yt-stream
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```
Verify logs:
```bash
pm2 status
pm2 logs
```

## 6. Configure Nginx Reverse Proxy + SSL
Create `/etc/nginx/sites-available/yt-stream`:
```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
Enable Nginx & HTTPS:
```bash
ln -s /etc/nginx/sites-available/yt-stream /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
certbot --nginx -d your-domain.com
```

## 7. Firewall & Updating `yt-dlp`
```bash
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw enable
```
Keep `yt-dlp` updated whenever YouTube changes extractors:
```bash
pip3 install --upgrade --break-system-packages yt-dlp
```

## 8. Daily PostgreSQL Backup Cron (Recommended)
```bash
mkdir -p /var/backups/yt-stream
crontab -e
```
Add daily 3:00 AM backup keeping last 7 days:
```cron
0 3 * * * pg_dump -U yt_user -h localhost yt_streamer | gzip > /var/backups/yt-stream/db-$(date +\%F).sql.gz && find /var/backups/yt-stream -name "db-*.sql.gz" -mtime +7 -delete
```
