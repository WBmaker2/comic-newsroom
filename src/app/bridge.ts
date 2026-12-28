type FlushHandler = () => Promise<void> | void;

let flushHandler: FlushHandler | null = null;

/** 편집기 저장을 새 버전 새로고침 전에 끝내기 위한 콜백 등록. 해제 함수를 돌려준다. */
export function registerFlushSave(handler: FlushHandler): () => void {
  flushHandler = handler;
  return () => {
    if (flushHandler === handler) flushHandler = null;
  };
}

export async function flushRegisteredSave(): Promise<void> {
  if (!flushHandler) return;
  try {
    await flushHandler();
  } catch {
    // 저장에 실패해도 새로고침은 막지 않는다. 편집기 저장 오류 배너가 따로 안내한다.
  }
}
