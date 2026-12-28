import { describe, expect, it } from 'vitest';
import { History } from '../../src/domain/history';

describe('History', () => {
  it('처음에는 undo/redo가 불가능하다', () => {
    const history = new History<string>(20);
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(false);
    expect(history.undo('now')).toBeNull();
    expect(history.redo('now')).toBeNull();
  });

  it('push한 이전 상태로 undo하고 다시 redo한다', () => {
    const history = new History<string>(20);
    history.push('s0'); // s0 -> s1
    history.push('s1'); // s1 -> s2
    expect(history.undo('s2')).toBe('s1');
    expect(history.undo('s1')).toBe('s0');
    expect(history.canUndo).toBe(false);
    expect(history.redo('s0')).toBe('s1');
    expect(history.redo('s1')).toBe('s2');
    expect(history.canRedo).toBe(false);
  });

  it('20단계 상한을 지켜 가장 오래된 기록을 버린다', () => {
    const history = new History<number>(20);
    for (let i = 0; i < 25; i += 1) history.push(i);
    expect(history.undoCount).toBe(20);
    let current = 25;
    const undone: number[] = [];
    for (let i = 0; i < 20; i += 1) {
      const prev = history.undo(current);
      expect(prev).not.toBeNull();
      if (prev === null) break;
      undone.push(prev);
      current = prev;
    }
    expect(undone).toHaveLength(20);
    expect(undone[0]).toBe(24);
    expect(undone[19]).toBe(5);
    expect(history.canUndo).toBe(false);
    expect(history.undo(current)).toBeNull();
  });

  it('새 편집을 push하면 redo 스택이 비워진다', () => {
    const history = new History<string>(20);
    history.push('s0');
    history.push('s1');
    expect(history.undo('s2')).toBe('s1');
    expect(history.canRedo).toBe(true);
    history.push('s1'); // s1에서 새 편집
    expect(history.canRedo).toBe(false);
    expect(history.redo('s3')).toBeNull();
    expect(history.undo('s3')).toBe('s1');
  });

  it('clear는 양쪽 스택을 비운다', () => {
    const history = new History<string>(20);
    history.push('a');
    history.push('b');
    history.undo('c');
    history.clear();
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(false);
  });
});

describe('History 라벨', () => {
  it('push 라벨이 undo를 거쳐 redo까지 따라간다', () => {
    const history = new History<string>(20);
    history.push('s0', '요소 추가');
    history.push('s1', '텍스트 입력');
    expect(history.pastLabels).toEqual(['요소 추가', '텍스트 입력']);
    expect(history.undo('s2')).toBe('s1');
    expect(history.futureLabels).toEqual(['텍스트 입력']);
    expect(history.undo('s1')).toBe('s0');
    expect(history.futureLabels).toEqual(['텍스트 입력', '요소 추가']);
    expect(history.redo('s0')).toBe('s1');
    expect(history.pastLabels).toEqual(['요소 추가']);
    expect(history.redo('s1')).toBe('s2');
    expect(history.pastLabels).toEqual(['요소 추가', '텍스트 입력']);
  });

  it('라벨을 생략하면 기본 라벨을 쓰고 새 편집 시 redo 라벨도 비운다', () => {
    const history = new History<string>(20);
    history.push('a');
    expect(history.pastLabels).toEqual(['편집']);
    history.undo('b');
    history.push('a', '새 편집');
    expect(history.futureLabels).toEqual([]);
    expect(history.pastLabels).toEqual(['새 편집']);
  });
});
