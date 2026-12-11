# 星光圣诞树 🎄

一个由绿色粒子、粉色星尘和金色圣诞挂球组成的互动相册。

**在线体验：https://dzhu3152-svg.github.io/christmas-tree/**

![圣诞树预览](docs/preview.png)

## 操作

- 默认是散落的星空；底部按钮可切换星空、球体和圣诞树。
- **握拳聚成球，张开手掌聚成圣诞树。**
- 点击金色挂球，或用食指指向后捏合，放大查看照片。
- 放大后可使用左右按钮或方向键切换照片，按 Esc 或点击「返回场景」返回。
- 点击「启用手势」并允许摄像头，预览会显示手指骨架、21 个关节和掌心位置。
- 摄像头默认关闭；不启用手势也能通过鼠标和屏幕按钮体验。

场景包括 51,200 个粒子和 32 颗金色挂球。识别在浏览器内完成，照片、手势模型与运行资源随网站一起提供。

## 本地运行

使用 Node.js 24 或更新版本：

```sh
npm ci
npm run dev
```

macOS 也可以双击 `启动圣诞树.command`。启动后按页面提示操作。

## 检查与构建

```sh
npm test
npm run lint
npm run build
```

本地默认使用网站根路径；GitHub Pages 项目路径构建：

```sh
PAGES_BASE_PATH=/christmas-tree/ npm run build
```

照片与 MediaPipe 资源会自动跟随部署路径。构建结果位于 `dist/`。

## 替换照片

在 `public/photos/` 中替换 `top.jpg` 和 `1.jpg` 至 `31.jpg`，保持文件名即可。当前使用原仓库的示例图片。

## 技术与来源

- React 18、Vite、TypeScript
- Three.js / React Three Fiber、Bloom 粒子光效
- MediaPipe Tasks Vision 手部识别

基于 [moleculemmeng020425/christmas-tree](https://github.com/moleculemmeng020425/christmas-tree) 改造，保留原仓库历史。原项目 README 标注 MIT License。手势模型与 WASM 的来源见 [public/vision/README.md](public/vision/README.md)。

状态和手势逻辑、资源路径、桌面及手机界面经过测试；真人摄像头识别效果取决于设备、光线和手部是否完整入镜。
