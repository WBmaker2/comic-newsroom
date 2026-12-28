/**
 * 스냅샷 기반 Undo/Redo 히스토리.
 * push(before, label)는 "이번 편집 직전 상태"와 그 편집의 라벨을 past에 넣고 redo 스택을 비운다.
 */
export class History<T> {
  private pastStack: T[] = [];
  private futureStack: T[] = [];
  private pastLabelStack: string[] = [];
  private futureLabelStack: string[] = [];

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

  /** 최근 편집 라벨이 뒤에 오는 past 라벨 목록. */
  get pastLabels(): string[] {
    return [...this.pastLabelStack];
  }

  get futureLabels(): string[] {
    return [...this.futureLabelStack];
  }

  push(before: T, label = '편집'): void {
    this.pastStack.push(before);
    this.pastLabelStack.push(label.trim() || '편집');
    if (this.pastStack.length > this.limit) {
      const extra = this.pastStack.length - this.limit;
      this.pastStack.splice(0, extra);
      this.pastLabelStack.splice(0, extra);
    }
    this.futureStack = [];
    this.futureLabelStack = [];
  }

  undo(current: T): T | null {
    const previous = this.pastStack.pop();
    const label = this.pastLabelStack.pop();
    if (previous === undefined) return null;
    this.futureStack.push(current);
    this.futureLabelStack.push(label ?? '편집');
    if (this.futureStack.length > this.limit) {
      const extra = this.futureStack.length - this.limit;
      this.futureStack.splice(0, extra);
      this.futureLabelStack.splice(0, extra);
    }
    return previous;
  }

  redo(current: T): T | null {
    const next = this.futureStack.pop();
    const label = this.futureLabelStack.pop();
    if (next === undefined) return null;
    this.pastStack.push(current);
    this.pastLabelStack.push(label ?? '편집');
    if (this.pastStack.length > this.limit) {
      const extra = this.pastStack.length - this.limit;
      this.pastStack.splice(0, extra);
      this.pastLabelStack.splice(0, extra);
    }
    return next;
  }

  clear(): void {
    this.pastStack = [];
    this.futureStack = [];
    this.pastLabelStack = [];
    this.futureLabelStack = [];
  }
}
