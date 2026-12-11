# 本地手势运行资源

WASM 文件复制自本项目安装的 `@mediapipe/tasks-vision@0.10.22-rc.20250304` 的 `wasm/` 目录，与 JavaScript SDK 版本一致。

手势模型来源（与原项目使用的模型一致）：
https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task

模型 SHA-256：`97952348cf6a6a4915c2ea1496b4b37ebabc50cbbf80571435643c455f2b0482`

模型与运行库均通过本地网站提供；识别在浏览器中进行。未来升级 SDK 时应同步替换 WASM 文件。
