#!/bin/zsh

cd -- "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

if ! command -v npm >/dev/null 2>&1; then
  print '未找到 Node.js / npm，请先安装 Node.js。'
  read -r '?按回车关闭窗口。'
  exit 1
fi

if [[ ! -x node_modules/.bin/vite ]]; then
  print '项目依赖尚未安装，请在此目录运行 npm ci 后重试。'
  read -r '?按回车关闭窗口。'
  exit 1
fi

if curl --silent --fail --max-time 2 'http://127.0.0.1:5173/package.json' | node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{try{process.exit(JSON.parse(s).name==="gesture-christmas-tree"?0:1)}catch{process.exit(1)}})' 2>/dev/null; then
  open 'http://127.0.0.1:5173'
  exit 0
fi

print '正在启动圣诞树，浏览器将自动打开。'
print '使用时请保留此窗口；按 Control+C 停止服务。'
npm run dev -- --host 127.0.0.1 --port 5173 --open
result=$?
if (( result != 0 && result != 130 )); then
  read -r '?启动失败，请查看上面的提示。按回车关闭窗口。'
fi
exit "$result"
