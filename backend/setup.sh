#!/bin/bash
# Backend setup script

echo "Setting up TA/DA Tracker backend..."

# Create virtual environment
python3 -m venv venv
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Create .env file if not exists
if [ ! -f .env ]; then
  cp .env.example .env
  echo ""
  echo "✏️  Please edit .env and set your ANTHROPIC_API_KEY"
  echo ""
fi

# Create uploads directory
mkdir -p uploads

echo ""
echo "✅ Setup complete!"
echo ""
echo "To start the server:"
echo "  source venv/bin/activate"
echo "  python main.py"
echo ""
echo "API docs: http://localhost:8000/docs"
echo ""
echo "Default admin login:"
echo "  Email: admin@agromonist.com"
echo "  Password: Admin@1234"
echo ""
