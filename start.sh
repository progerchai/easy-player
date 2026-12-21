#!/bin/bash

echo "🎬 EasyPlayer React - 正在安装依赖..."
echo ""

cd "$(dirname "$0")" || exit 1
if [ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]; then
    source "${NVM_DIR:-$HOME/.nvm}/nvm.sh" --no-use
    nvm use || exit 1
fi
node -e 'const [major, minor] = process.versions.node.split(".").map(Number); process.exit(major > 22 || major === 22 && minor >= 12 ? 0 : 1)' || {
    echo "请安装 Node.js 22.12.0 或更高版本"
    exit 1
}

# 安装依赖
npm ci

if [ $? -ne 0 ]; then
    echo ""
    echo "❌ 安装失败，请检查网络连接"
    exit 1
fi

echo ""
echo "✅ 依赖安装完成！"
echo ""
echo "🚀 启动开发模式..."
echo ""
echo "提示："
echo "  - 按 Ctrl+C 停止应用"
echo "  - 访问 http://localhost:5173 查看 Web 版本"
echo ""

npm run electron:dev
