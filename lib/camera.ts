export interface CameraIssue {
  title: string;
  message: string;
}

function errorName(error: unknown): string {
  return typeof error === 'object' && error !== null && 'name' in error
    ? String(error.name)
    : 'UnknownError';
}

export function describeCameraError(error: unknown): CameraIssue {
  switch (errorName(error)) {
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return {
        title: '未检测到摄像头',
        message: '当前浏览器没有找到可用的摄像头。请接入摄像头后重新检测，或用手机浏览器打开这个链接。',
      };
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return {
        title: '摄像头权限未开启',
        message: '请在浏览器的网站权限中允许使用摄像头。Mac 还需在“系统设置 → 隐私与安全性 → 摄像头”中允许当前浏览器。设置好后重新检测。',
      };
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return {
        title: '摄像头暂时无法使用',
        message: '摄像头可能被其他应用占用，或连接已中断。请关闭正在使用摄像头的视频会议等应用，检查连接后重新检测。',
      };
    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return {
        title: '摄像头暂不兼容',
        message: '当前摄像头无法提供可用画面。请尝试其他摄像头，或使用手机浏览器打开。',
      };
    case 'NotSupportedError':
      return {
        title: '当前浏览器无法调用摄像头',
        message: '请复制这个网页的 HTTPS 链接，在 Chrome、Edge 或 Safari 中打开。',
      };
    default:
      return {
        title: '摄像头启动失败',
        message: '请检查摄像头连接后重试。如果仍无法启动，请使用 Chrome、Edge 或 Safari 打开这个链接。',
      };
  }
}

type CameraDevices = Pick<MediaDevices, 'getUserMedia'>;

export async function requestCameraStream(devices: CameraDevices | undefined): Promise<MediaStream> {
  if (!devices?.getUserMedia) {
    throw new DOMException('Camera API unavailable', 'NotSupportedError');
  }
  try {
    return await devices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } },
    });
  } catch (error) {
    // Some devices cannot satisfy the preferred camera configuration. Ask for
    // any video source before reporting that no camera is available.
    if (!['NotFoundError', 'OverconstrainedError', 'ConstraintNotSatisfiedError'].includes(errorName(error))) {
      throw error;
    }
    return devices.getUserMedia({ video: true, audio: false });
  }
}

interface CameraEnvironment {
  mediaDevices?: CameraDevices;
  requestFrame: typeof requestAnimationFrame;
  cancelFrame: typeof cancelAnimationFrame;
}

export interface CameraController {
  start(): Promise<void>;
  stop(): void;
}

export function createCameraController(
  video: HTMLVideoElement,
  onFrame: () => Promise<void>,
  onError: (error: unknown) => void,
  environment: CameraEnvironment = {
    mediaDevices: navigator.mediaDevices,
    requestFrame: callback => requestAnimationFrame(callback),
    cancelFrame: id => cancelAnimationFrame(id),
  },
): CameraController {
  let stopped = false;
  let stream: MediaStream | null = null;
  let frameId: number | null = null;

  const stop = () => {
    stopped = true;
    if (frameId !== null) environment.cancelFrame(frameId);
    if (stream) {
      for (const track of stream.getTracks()) {
        track.removeEventListener('ended', disconnected);
        track.stop();
      }
      // An older, cancelled request must not detach a newer camera stream.
      if (video.srcObject === stream) {
        video.pause();
        video.srcObject = null;
      }
      stream = null;
    }
  };

  const disconnected = () => {
    if (stopped) return;
    stop();
    onError(new DOMException('Camera disconnected', 'NotReadableError'));
  };

  const nextFrame = async () => {
    if (stopped) return;
    try {
      if (video.readyState >= 2) await onFrame();
      if (!stopped) frameId = environment.requestFrame(nextFrame);
    } catch (error) {
      if (stopped) return;
      stop();
      onError(error);
    }
  };

  return {
    async start() {
      if (stopped) return;
      try {
        const acquired = await requestCameraStream(environment.mediaDevices);
        if (stopped) {
          acquired.getTracks().forEach(track => track.stop());
          return;
        }
        stream = acquired;
        stream.getVideoTracks().forEach(track => track.addEventListener('ended', disconnected));
        video.muted = true;
        video.playsInline = true;
        video.srcObject = stream;
        await video.play();
        if (!stopped) frameId = environment.requestFrame(nextFrame);
      } catch (error) {
        stop();
        throw error;
      }
    },
    stop,
  };
}
