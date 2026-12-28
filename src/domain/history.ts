/**
 * 스냅샷 기반 Undo/Redo 히스토리.
 * push(before)는 "이번 편집 직전 상태"를 past에 넣고 redo 스택을 비운다.
 */
export class History<T> {
  private pastStack: T[] = [];
  private futureStack: T[] = [];

  constructor(public readonly limit = 20) {
    if (!Number.isInteger(limit) || limit < 1) {
      throw new Error('히스토리 한계는 1 이상의 정수여야 해요.');
    }
  }

  get canUndo(): boolean {
    return this.pastStack.length > 0;
  }

  get canRedo(): boolean {
    return this.futureStack.length > 0;
  }

  get undoCount(): number {
    return this.pastStack.length;
  }

  get redoCount(): number {
    return this.futureStack.length;
  }

  get past(): T[] {
    return [...this.pastStack];
  }

  get future(): T[] {
    return [...this.futureStack];
  }

  push(before: T): void {
    this.pastStack.push(before);
    if (this.pastStack.length > this.limit) {
      this.pastStack.splice(0, this.pastStack.length - this.limit);
    }
    this.futureStack = [];
  }

  undo(current: T): T | null {
    const previous = this.pastStack.pop();
    if (previous === undefined) return null;
    this.futureStack.push(current);
    if (this.futureStack.length > this.limit) {
      this.futureStack.splice(0, this.futureStack.length - this.limit);
    }
    return previous;
  }

  redo(current: T): T | null {
    const next = this.futureStack.pop();
    if (next === undefined) return null;
    this.pastStack.push(current);
    if (this.pastStack.length > this.limit) {
      this.pastStack.splice(0, this.pastStack.length - this.limit);
    }
    return next;
  }

  clear(): void {
    this.pastStack = [];
    this.futureStack = [];
  }
}
