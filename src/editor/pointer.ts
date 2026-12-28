import type {
  ComicElement,
  ComicProject,
  Panel,
  PanelSlot,
  ResizeHandleId,
} from '../domain/types';
import {
  MIN_SIZE_BY_TYPE,
  normalizeRotation,
  resizeElementBox,
  snapBoxPosition,
} from '../domain/elements';
import { elementPageBox } from '../domain/layout';
import { updateElementInProject } from '../domain/project';
import { slotsForTemplate } from '../domain/templates';

export interface CanvasGuides {
  panelId: string;
  centerX: boolean;
  centerY: boolean;
}

export interface CanvasPointerCallbacks {
  getProject(): ComicProject;
  getSelectedId(): string | null;
  getSelectedIds(): string[];
  getSvg(): SVGSVGElement | null;
  selectElement(id: string | null, panelId?: string | null): void;
  toggleElementSelection(id: string): void;
  selectPanel(panelId: string): void;
  beginTransaction(label?: string): void;
  updateLive(mutator: (project: ComicProject) => ComicProject): void;
  commitTransaction(): void;
  cancelTransaction(): void;
  setSnapGuides(guides: CanvasGuides | null): void;
  activateElement?(id: string): void;
}

interface PagePoint {
  x: number;
  y: number;
}

type DragState =
  | {
      kind: 'move';
      pointerId: number;
      elementId: string;
      panelId: string;
      slot: PanelSlot;
      startEl: ComicElement;
      startPage: PagePoint;
      group: Array<{ id: string; x: number; y: number }>;
    }
  | {
      kind: 'resize';
      pointerId: number;
      elementId: string;
      panelId: string;
      slot: PanelSlot;
      startEl: ComicElement;
      startPage: PagePoint;
      handle: ResizeHandleId;
    }
  | {
      kind: 'rotate';
      pointerId: number;
      elementId: string;
      panelId: string;
      startEl: ComicElement;
      center: PagePoint;
      startPointerAngle: number;
      startRot: number;
    };

const SNAP_PX = 10;
const MAX_SNAP_NORM = 2.2;

function isResizeHandle(value: string | null): value is ResizeHandleId {
  return value === 'nw' || value === 'ne' || value === 'sw' || value === 'se';
}

function clientToPage(svg: SVGSVGElement, clientX: number, clientY: number): PagePoint | null {
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const point = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  return { x: point.x, y: point.y };
}

/** 회전된 요소의 로컬 좌표계로 페이지 이동량을 바꾼다. */
export function pageDeltaToLocal(dx: number, dy: number, rotDeg: number): { x: number; y: number } {
  const rad = (rotDeg * Math.PI) / 180;
  return {
    x: dx * Math.cos(rad) + dy * Math.sin(rad),
    y: -dx * Math.sin(rad) + dy * Math.cos(rad),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function findElement(project: ComicProject, id: string): { panel: Panel; element: ComicElement } | null {
  for (const panel of project.panels) {
    const element = panel.elements.find((el) => el.id === id);
    if (element) return { panel, element };
  }
  return null;
}

/**
 * 편집 SVG의 포인터 조작(선택·이동·크기·회전)을 직접 처리한다.
 * 무대 컨테이너에 리스너를 붙여, SVG를 다시 그려도 캡처가 유지된다.
 */
export function attachCanvasPointer(
  stage: HTMLElement,
  callbacks: CanvasPointerCallbacks,
): () => void {
  let drag: DragState | null = null;

  const onPointerDown = (event: PointerEvent): void => {
    if (drag) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const svg = target.closest('svg.comic-svg--edit') as SVGSVGElement | null;
    if (!svg || !stage.contains(svg)) return;

    const project = callbacks.getProject();
    const selectedId = callbacks.getSelectedId();
    const page = clientToPage(svg, event.clientX, event.clientY);
    if (!page) return;

    const handleEl = target.closest('[data-handle]');
    if (handleEl && selectedId) {
      const found = findElement(project, selectedId);
      if (!found) return;
      const panelIndex = project.panels.findIndex((p) => p.id === found.panel.id);
      const slot = slotsForTemplate(project.templateId)[panelIndex];
      if (!slot) return;
      const handle = handleEl.getAttribute('data-handle');
      callbacks.beginTransaction(handle === 'rotate' ? '요소 회전' : '요소 크기 조절');
      if (handle === 'rotate') {
        const box = elementPageBox(found.element, slot);
        const center = { x: box.cx, y: box.cy };
        drag = {
          kind: 'rotate',
          pointerId: event.pointerId,
          elementId: found.element.id,
          panelId: found.panel.id,
          startEl: found.element,
          center,
          startPointerAngle: (Math.atan2(page.y - center.y, page.x - center.x) * 180) / Math.PI,
          startRot: found.element.rot,
        };
      } else if (isResizeHandle(handle)) {
        drag = {
          kind: 'resize',
          pointerId: event.pointerId,
          elementId: found.element.id,
          panelId: found.panel.id,
          slot,
          startEl: found.element,
          startPage: page,
          handle,
        };
      } else {
        callbacks.cancelTransaction();
        return;
      }
      try {
        stage.setPointerCapture(event.pointerId);
      } catch {
        // 캡처 실패 시에도 무대 위 이동은 계속 처리된다.
      }
      event.preventDefault();
      return;
    }

    const elementEl = target.closest('[data-element-id]');
    if (elementEl) {
      const id = elementEl.getAttribute('data-element-id');
      if (!id) return;
      const found = findElement(project, id);
      if (!found) return;
      const panelIndex = project.panels.findIndex((p) => p.id === found.panel.id);
      const slot = slotsForTemplate(project.templateId)[panelIndex];
      if (!slot) return;
      if (event.shiftKey || event.metaKey || event.ctrlKey) {
        callbacks.toggleElementSelection(id);
        event.preventDefault();
        return;
      }
      const alreadySelected = callbacks.getSelectedIds().includes(id);
      if (!alreadySelected) callbacks.selectElement(id, found.panel.id);
      const selected = new Set(alreadySelected ? callbacks.getSelectedIds() : [id]);
      const group = found.panel.elements
        .filter((item) => selected.has(item.id))
        .map((item) => ({ id: item.id, x: item.x, y: item.y }));
      if (!group.length) group.push({ id, x: found.element.x, y: found.element.y });
      callbacks.beginTransaction('요소 이동');
      drag = {
        kind: 'move',
        pointerId: event.pointerId,
        elementId: id,
        panelId: found.panel.id,
        slot,
        startEl: found.element,
        startPage: page,
        group,
      };
      try {
        stage.setPointerCapture(event.pointerId);
      } catch {
        // 무시
      }
      event.preventDefault();
      return;
    }

    const panelEl = target.closest('[data-panel-id]');
    if (panelEl) {
      const panelId = panelEl.getAttribute('data-panel-id');
      if (panelId && project.panels.some((panel) => panel.id === panelId)) {
        callbacks.selectPanel(panelId);
      }
      return;
    }

    callbacks.selectElement(null);
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const svg = callbacks.getSvg();
    if (!svg) return;
    const page = clientToPage(svg, event.clientX, event.clientY);
    if (!page) return;
    event.preventDefault();

    if (drag.kind === 'move') {
      const ctm = svg.getScreenCTM();
      const pxPerUnit = ctm ? Math.hypot(ctm.a, ctm.b) : 1;
      const dxNorm = ((page.x - drag.startPage.x) / drag.slot.w) * 100;
      const dyNorm = ((page.y - drag.startPage.y) / drag.slot.h) * 100;
      const thresholdX = event.shiftKey
        ? 0
        : clamp((SNAP_PX / Math.max(pxPerUnit, 0.01) / drag.slot.w) * 100, 0, MAX_SNAP_NORM);
      const thresholdY = event.shiftKey
        ? 0
        : clamp((SNAP_PX / Math.max(pxPerUnit, 0.01) / drag.slot.h) * 100, 0, MAX_SNAP_NORM);
      const snap = snapBoxPosition(
        {
          x: drag.startEl.x + dxNorm,
          y: drag.startEl.y + dyNorm,
          w: drag.startEl.w,
          h: drag.startEl.h,
        },
        drag.slot,
        { x: thresholdX, y: thresholdY },
      );
      const state = drag;
      const shiftX = snap.x - state.startEl.x;
      const shiftY = snap.y - state.startEl.y;
      callbacks.updateLive((project) => {
        let next = project;
        for (const member of state.group) {
          next = updateElementInProject(next, state.panelId, member.id, (el) => ({
            ...el,
            x: member.x + shiftX,
            y: member.y + shiftY,
          }));
        }
        return next;
      });
      callbacks.setSnapGuides({
        panelId: state.panelId,
        centerX: snap.centerX,
        centerY: snap.centerY,
      });
      return;
    }

    if (drag.kind === 'resize') {
      const local = pageDeltaToLocal(
        page.x - drag.startPage.x,
        page.y - drag.startPage.y,
        drag.startEl.rot,
      );
      const dxNorm = (local.x / drag.slot.w) * 100;
      const dyNorm = (local.y / drag.slot.h) * 100;
      const min = MIN_SIZE_BY_TYPE[drag.startEl.type] ?? { w: 4, h: 4 };
      const box = resizeElementBox(drag.startEl, drag.handle, dxNorm, dyNorm, min.w, min.h);
      const state = drag;
      callbacks.updateLive((project) =>
        updateElementInProject(project, state.panelId, state.elementId, (el) => ({
          ...el,
          x: box.x,
          y: box.y,
          w: box.w,
          h: box.h,
        })),
      );
      callbacks.setSnapGuides(null);
      return;
    }

    const nowAngle = (Math.atan2(page.y - drag.center.y, page.x - drag.center.x) * 180) / Math.PI;
    const raw = drag.startRot + (nowAngle - drag.startPointerAngle);
    const snapped = normalizeRotation(Math.round(raw / 15) * 15);
    const state = drag;
    callbacks.updateLive((project) =>
      updateElementInProject(project, state.panelId, state.elementId, (el) => ({
        ...el,
        rot: snapped,
      })),
    );
    callbacks.setSnapGuides(null);
  };

  const finishDrag = (commit: boolean): void => {
    if (!drag) return;
    const pointerId = drag.pointerId;
    drag = null;
    try {
      if (stage.hasPointerCapture(pointerId)) stage.releasePointerCapture(pointerId);
    } catch {
      // 무시
    }
    if (commit) callbacks.commitTransaction();
    else callbacks.cancelTransaction();
    callbacks.setSnapGuides(null);
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    finishDrag(true);
  };

  const onPointerCancel = (event: PointerEvent): void => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    finishDrag(true);
  };

  const onLostPointerCapture = (event: PointerEvent): void => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    finishDrag(true);
  };

  const onDoubleClick = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const elementEl = target.closest('[data-element-id]');
    const id = elementEl?.getAttribute('data-element-id');
    if (id) callbacks.activateElement?.(id);
  };

  stage.addEventListener('pointerdown', onPointerDown);
  stage.addEventListener('pointermove', onPointerMove);
  stage.addEventListener('pointerup', onPointerUp);
  stage.addEventListener('pointercancel', onPointerCancel);
  stage.addEventListener('lostpointercapture', onLostPointerCapture);
  stage.addEventListener('dblclick', onDoubleClick);

  return () => {
    stage.removeEventListener('pointerdown', onPointerDown);
    stage.removeEventListener('pointermove', onPointerMove);
    stage.removeEventListener('pointerup', onPointerUp);
    stage.removeEventListener('pointercancel', onPointerCancel);
    stage.removeEventListener('lostpointercapture', onLostPointerCapture);
    stage.removeEventListener('dblclick', onDoubleClick);
    if (drag) finishDrag(false);
  };
}
