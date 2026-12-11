# 手势粒子圣诞树

[打开在线体验](https://dzhu3152-svg.github.io/christmas-tree/)

基于 [fuguther/gesture-christmas-tree-2](https://github.com/fuguther/gesture-christmas-tree-2)（源提交 `da1b3acc1c13ad7f1b0c4eb712f0ced314bc3c75`），保留原版的粒子、辉光和手势玩法。

![原版发光粒子效果](docs/preview.png)

打开网页后点击“启用摄像头”，允许使用摄像头。等右上角显示 `VISION ACTIVE` 后，将单手放在镜头前，尽量让整只手出现在画面中。摄像头不会在打开网页时自动启动；点击右上角状态按钮可关闭摄像头。

| 手势 | 效果 |
| --- | --- |
| 握拳 | 粒子聚成圣诞树；移动拳头控制旋转 |
| 张开手 | 粒子爆炸散开 |
| 伸出食指 | 切换经典圣诞、冰雪奇缘、梦幻粉紫主题 |
| 伸出食指和中指 | 触发约 10 秒飘雪 |
| 伸出食指、中指和无名指 | 触发多层烟花 |

重复触发换色或烟花时，先收回手指再伸出。识别在浏览器中运行，页面不会把摄像头画面上传到服务器。手机使用支持摄像头权限的浏览器打开；若聊天软件内置浏览器无法调用摄像头，请选择“在浏览器中打开”。

## 摄像头无法启动时

- **未检测到摄像头**：接入摄像头后点击“重新检测摄像头”，或直接在有摄像头的手机上打开链接。
- **摄像头权限未开启**：允许网站的摄像头权限；Mac 还需检查系统的“隐私与安全性 → 摄像头”。
- **摄像头暂时无法使用**：检查连接，关闭占用摄像头的视频会议等应用后重新检测。
- 内置浏览器无法调用摄像头时，可复制链接到 Chrome、Edge 或 Safari。

不启用摄像头时，点击“先看粒子”即可继续浏览粒子星空。

## 本地运行

安装 Node.js 24，然后运行：

```sh
npm ci
npm run dev
```

打开 `http://127.0.0.1:5173/`。macOS 也可双击 `启动圣诞树.command`。

## 检查与发布

```sh
npm test
npm run typecheck
PAGES_BASE_PATH=/christmas-tree/ npm run build
npm run preview -- --host 127.0.0.1
```

推送到 `main` 后，GitHub Actions 自动检查、构建并部署至 GitHub Pages。默认构建使用根路径；项目站通过 `PAGES_BASE_PATH` 指定子路径。

MediaPipe 脚本和模型由 `predev` / `prebuild` 从锁定的 npm 包复制到 `public/vendor/`，与网页一起发布。Tailwind 样式在构建时生成，无需运行时访问 CDN。

此版本额外修复了原项目烟花颜色数组的构造错误，并补充手机布局适配、摄像头、计时器和 WebGL 资源清理。此前的照片版本保留在本仓库 Git 历史中。
