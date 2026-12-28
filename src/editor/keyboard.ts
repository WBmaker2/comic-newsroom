import { isEditableTarget } from '../ui/dom';
import { hasOpenModal } from '../ui/modal';

export interface EditorKeyboardCallbacks {
  hasSelection(): boolean;
  moveSelected(dx: number, dy: number): void;
  deleteSelected(): void;
  duplicateSelected(): void;
  undo(): void;
  redo(): void;
  deselect(): void;
  selectPrevPanel(): void;
  selectNextPanel(): void;
  bringToFront(): void;
  sendToBack(): void;
  selectAllInPanel(): void;
  copySelected(): void;
  pasteCopied(): void;
  isReadOnly?(): boolean;
}

/**
 * 편집기 전역 단축키.
 * 입력 요소에 포커스가 있거나 모달이 열려 있으면 동작하지 않는다.
 */
export function attachEditorKeyboard(callbacks: EditorKeyboardCallbacks): () => void {
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented) return;
    if (hasOpenModal()) return;
    if (callbacks.isReadOnly?.()) return;
    if (isEditableTarget(event.target)) return;

    const mod = event.metaKey || event.ctrlKey;
    const key = event.key;

    // 칸 이동은 선택 여부와 상관없이 PageUp/PageDown으로 한다.
    if (!mod && !event.altKey) {
      if (key === 'PageUp') {
        event.preventDefault();
        callbacks.selectPrevPanel();
        return;
      }
      if (key === 'PageDown') {
        event.preventDefault();
        callbacks.selectNextPanel();
        return;
      }
    }

    if (mod && !event.altKey) {
      const lower = key.toLowerCase();
      if (lower === 'z') {
        event.preventDefault();
        if (event.shiftKey) callbacks.redo();
        else callbacks.undo();
        return;
      }
      if (lower === 'y') {
        event.preventDefault();
        callbacks.redo();
        return;
      }
      if (lower === 'a') {
        event.preventDefault();
        callbacks.selectAllInPanel();
        return;
      }
      if (lower === 'c') {
        if (!callbacks.hasSelection()) return;
        event.preventDefault();
        callbacks.copySelected();
        return;
      }
      if (lower === 'v') {
        event.preventDefault();
        callbacks.pasteCopied();
        return;
      }
      if (lower === 'd') {
        if (!callbacks.hasSelection()) return;
        event.preventDefault();
        callbacks.duplicateSelected();
        return;
      }
    }

    if (!callbacks.hasSelection()) return;

    switch (key) {
      case 'ArrowLeft':
      case 'ArrowRight':
      case 'ArrowUp':
      case 'ArrowDown': {
        if (mod || event.altKey) return;
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        if (key === 'ArrowLeft') callbacks.moveSelected(-step, 0);
        else if (key === 'ArrowRight') callbacks.moveSelected(step, 0);
        else if (key === 'ArrowUp') callbacks.moveSelected(0, -step);
        else callbacks.moveSelected(0, step);
        return;
      }
      case 'Delete':
      case 'Backspace': {
        event.preventDefault();
        callbacks.deleteSelected();
        return;
      }
      case 'Escape': {
        event.preventDefault();
        callbacks.deselect();
        return;
      }
      case '[': {
        if (mod || event.altKey) return;
        event.preventDefault();
        callbacks.sendToBack();
        return;
      }
      case ']': {
        if (mod || event.altKey) return;
        event.preventDefault();
        callbacks.bringToFront();
        return;
      }
      default:
        return;
    }
  };

  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
