#!/usr/bin/env bash
set -euo pipefail

# AWS Free Tier (Ubuntu 24.04 LTS, t2.micro / t3.micro) setup script
# Usage:
#   GEMINI_API_KEY="your_key" bash ec2-setup.sh

REPO_URL="${REPO_URL:-https://github.com/yogeshpagar04/AI-chat-with-Pdf.git}"
APP_DIR="/opt/ai-chat-with-pdf"
GEMINI_API_KEY="${GEMINI_API_KEY:-}"

if [ -z "$GEMINI_API_KEY" ]; then
  read -rsp "Enter your GEMINI_API_KEY: " GEMINI_API_KEY
  echo ""
fi

if [ -z "$GEMINI_API_KEY" ]; then
  echo "Error: GEMINI_API_KEY cannot be empty."
  exit 1
fi

echo "==> 1. Configuring 2 GB swap for Free Tier 1 GB RAM stability..."
if [ ! -f /swapfile ]; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

echo "==> 2. Installing system dependencies (Python, Node.js 20, Nginx, Git)..."
sudo apt-get update -y
sudo apt-get install -y python3 python3-venv python3-pip nginx git curl ca-certificates
if ! command -v node >/dev/null 2>&1 || [ "$(node -v | sed 's/v//' | cut -d. -f1)" -lt 18 ]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

echo "==> 3. Cloning/updating repository in $APP_DIR..."
if [ -d "$APP_DIR/.git" ]; then
  sudo git -C "$APP_DIR" pull origin main
else
  sudo git clone "$REPO_URL" "$APP_DIR"
fi
sudo chown -R "$USER:$USER" "$APP_DIR"

echo "==> 4. Setting up Python backend..."
cd "$APP_DIR/backend"
python3 -m venv .venv
.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r requirements-render.txt

cat > "$APP_DIR/backend/.env" <<EOF
APP_NAME=AI Chat With PDF
APP_ENV=production
DEBUG=false
HOST=127.0.0.1
PORT=8000
GEMINI_API_KEY=$GEMINI_API_KEY
GEMINI_MODEL=gemini-3.5-flash-lite
EMBEDDING_PROVIDER=gemini
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
CHUNK_SIZE=1000
CHUNK_OVERLAP=200
TOP_K_RESULTS=5
MAX_FILE_SIZE_MB=25
ALLOWED_ORIGINS=*
STORAGE_DIR=./storage
EOF
chmod 600 "$APP_DIR/backend/.env"

echo "==> 5. Building React frontend (same-origin /api proxy)..."
cd "$APP_DIR/frontend"
npm ci
VITE_API_BASE_URL=/ npm run build

echo "==> 6. Configuring systemd service and Nginx..."
sudo cp "$APP_DIR/deploy/aws/ai-chat-backend.service" /etc/systemd/system/ai-chat-backend.service
sudo sed -i "s/User=ubuntu/User=$USER/g" /etc/systemd/system/ai-chat-backend.service
sudo systemctl daemon-reload
sudo systemctl enable ai-chat-backend
sudo systemctl restart ai-chat-backend

sudo cp "$APP_DIR/deploy/aws/nginx.conf" /etc/nginx/sites-available/ai-chat-with-pdf
sudo ln -sf /etc/nginx/sites-available/ai-chat-with-pdf /etc/nginx/sites-enabled/ai-chat-with-pdf
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl restart nginx

echo ""
echo "==> Deployment complete!"
echo "Check backend health: curl -s http://localhost/health"
echo "Open in browser: http://$(curl -s http://169.254.169.254/latest/meta-data/public-ipv4 2>/dev/null || echo '<YOUR_EC2_PUBLIC_IP>')"
