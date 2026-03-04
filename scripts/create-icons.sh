#!/bin/bash

# GitHub Stars Manager - Icon Creator Script
# 此脚本使用 ImageMagick 创建简单的占位图标

echo "🎨 GitHub Stars Manager - Icon Creator"
echo "======================================="
echo ""

# Check if ImageMagick is installed
if ! command -v convert &> /dev/null; then
    echo "❌ ImageMagick 未安装"
    echo ""
    echo "请安装 ImageMagick 后再运行此脚本："
    echo "  macOS: brew install imagemagick"
    echo "  Ubuntu: sudo apt-get install imagemagick"
    echo ""
    echo "或者，你可以手动下载图标："
    echo "  1. 访问: https://github.githubassets.com/images/icons/emoji/unicode/2b50.png"
    echo "  2. 下载并调整为 16px, 48px, 128px 三个尺寸"
    echo "  3. 保存到 icons/ 目录"
    exit 1
fi

# Create icons directory if it doesn't exist
mkdir -p icons

# Create icons
echo "📁 创建图标..."

# Create a simple star icon using SVG
cat > /tmp/star.svg << 'EOF'
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#58a6ff;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#1f6feb;stop-opacity:1" />
    </linearGradient>
  </defs>
  <rect width="128" height="128" rx="24" fill="#0d1117"/>
  <path fill="url(#grad)" d="M64 20c-2 0-3.8 1.2-4.6 3l-12 28-30 2c-2.1.1-3.9 1.5-4.4 3.5-.5 2 .3 4.1 2 5.3l22 17-7 30c-.5 2.1.5 4.3 2.3 5.5 1.8 1.2 4.1 1.1 5.8-.2l24-16 24 16c1.7 1.3 4 1.4 5.8.2 1.8-1.2 2.8-3.4 2.3-5.5l-7-30 22-17c1.7-1.2 2.5-3.3 2-5.3-.5-2-2.3-3.4-4.4-3.5l-30-2-12-28c-.8-1.8-2.6-3-4.6-3z"/>
</svg>
EOF

# Convert SVG to PNG at different sizes
convert /tmp/star.svg -resize 16x16 icons/icon16.png
convert /tmp/star.svg -resize 48x48 icons/icon48.png
convert /tmp/star.svg -resize 128x128 icons/icon128.png

# Clean up
rm /tmp/star.svg

echo "✅ 图标创建完成！"
echo ""
echo "生成的文件:"
echo "  - icons/icon16.png"
echo "  - icons/icon48.png"
echo "  - icons/icon128.png"
echo ""
echo "🚀 现在可以加载扩展了！"
