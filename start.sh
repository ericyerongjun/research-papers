#!/bin/bash
set -e

echo "🔬 Research Paper Manager — Starting..."
echo ""

# Check for required tools
command -v python3 >/dev/null 2>&1 || { echo "❌ python3 is required"; exit 1; }
command -v node >/dev/null 2>&1 || { echo "❌ node is required"; exit 1; }
command -v npm >/dev/null 2>&1 || { echo "❌ npm is required"; exit 1; }

# Install backend dependencies
echo "📦 Installing backend dependencies..."
cd backend
if [ ! -d "venv" ]; then
  python3 -m venv venv
fi
source venv/bin/activate
pip install -q -r requirements.txt

# Install frontend dependencies
echo "📦 Installing frontend dependencies..."
cd ../frontend
npm install --silent

cd ..

# Start both servers
echo ""
echo "🚀 Starting backend on http://localhost:8000"
echo "🚀 Starting frontend on http://localhost:3000"
echo ""
echo "Press Ctrl+C to stop both servers."
echo ""

# Use concurrently if available, else use background processes
if command -v npx >/dev/null 2>&1; then
  npx concurrently \
    --names "BACKEND,FRONTEND" \
    --prefix-colors "cyan,magenta" \
    "cd backend && source venv/bin/activate && uvicorn main:app --host 0.0.0.0 --port 8000 --reload" \
    "cd frontend && npm run dev -- --port 3000"
else
  # Fallback: run in background
  (cd backend && source venv/bin/activate && uvicorn main:app --host 0.0.0.0 --port 8000 --reload) &
  BACKEND_PID=$!
  (cd frontend && npm run dev -- --port 3000) &
  FRONTEND_PID=$!

  trap "kill $BACKEND_PID $FRONTEND_PID" EXIT
  wait
fi
