import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';

interface RowSnapshot {
  top: number;
  height: number;
  midY: number;
}

interface UsePointerReorderOptions {
  itemCount: number;
  onMove: (fromIdx: number, toIdx: number) => Promise<unknown> | unknown;
  onDragStart?: (fromIdx: number) => void;
  disabled?: boolean;
  gapPx?: number;
}

export function usePointerReorder({
  itemCount,
  onMove,
  onDragStart,
  disabled = false,
  gapPx = 8,
}: UsePointerReorderOptions) {
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [targetInsertIdx, setTargetInsertIdx] = useState<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [rowPitch, setRowPitch] = useState(70);

  const rowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const listRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    sourceIdx: number;
    startClientY: number;
    origMidY: number;
    snapshots: RowSnapshot[];
    targetIdx: number;
  } | null>(null);

  function handlePointerDown(e: ReactPointerEvent<HTMLElement>, index: number) {
    if (disabled || itemCount <= 1) return;
    e.stopPropagation();

    const snapshots: RowSnapshot[] = Array.from({ length: itemCount }, (_, idx) => {
      const el = rowRefs.current[idx];
      if (!el) return { top: 0, height: 62, midY: idx * (62 + gapPx) + 31 };
      const rect = el.getBoundingClientRect();
      return {
        top: rect.top,
        height: rect.height,
        midY: rect.top + rect.height / 2,
      };
    });

    const firstHeight = snapshots[index]?.height ?? 62;
    const measuredPitch =
      snapshots.length >= 2 && snapshots[1].top > snapshots[0].top
        ? snapshots[1].top - snapshots[0].top
        : firstHeight + gapPx;

    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      sourceIdx: index,
      startClientY: e.clientY,
      origMidY: snapshots[index]?.midY ?? e.clientY,
      snapshots,
      targetIdx: index,
    };

    onDragStart?.(index);
    setRowPitch(measuredPitch);
    setDragOffsetY(0);
    setDraggingIdx(index);
    setTargetInsertIdx(index);

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(10);
      } catch {
        // Ignore vibration permission errors.
      }
    }
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLElement>) {
    const state = dragStateRef.current;
    if (!state) return;

    const deltaY = e.clientY - state.startClientY;
    const draggedCenterY = state.origMidY + deltaY;

    let nextIdx = state.snapshots.length - 1;
    for (let i = 0; i < state.snapshots.length; i += 1) {
      if (draggedCenterY < state.snapshots[i].midY) {
        nextIdx = i;
        break;
      }
    }
    const clampedIdx = Math.max(0, Math.min(state.snapshots.length - 1, nextIdx));
    state.targetIdx = clampedIdx;
    setDragOffsetY(deltaY);
    setTargetInsertIdx(clampedIdx);
  }

  async function handlePointerUp(e: ReactPointerEvent<HTMLElement>) {
    const state = dragStateRef.current;
    if (!state) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const fromIdx = state.sourceIdx;
    const toIdx = state.targetIdx;

    dragStateRef.current = null;
    setDraggingIdx(null);
    setTargetInsertIdx(null);
    setDragOffsetY(0);

    if (toIdx !== fromIdx) {
      await onMove(fromIdx, toIdx);
    }
  }

  function handlePointerCancel() {
    dragStateRef.current = null;
    setDraggingIdx(null);
    setTargetInsertIdx(null);
    setDragOffsetY(0);
  }

  const indicatorTopPx = (() => {
    const state = dragStateRef.current;
    if (draggingIdx === null || targetInsertIdx === null || !state || !listRef.current) {
      return null;
    }
    if (targetInsertIdx === draggingIdx) return null;
    const listTop = listRef.current.getBoundingClientRect().top;
    const targetSnap = state.snapshots[targetInsertIdx];
    if (!targetSnap) return null;
    return targetInsertIdx > draggingIdx
      ? targetSnap.top - listTop + targetSnap.height + 2
      : targetSnap.top - listTop - 5;
  })();

  function getItemStyle(index: number): CSSProperties {
    const isSource = draggingIdx === index;
    let shiftY = 0;
    if (draggingIdx !== null && targetInsertIdx !== null && !isSource) {
      if (targetInsertIdx > draggingIdx && index > draggingIdx && index <= targetInsertIdx) {
        shiftY = -rowPitch;
      } else if (targetInsertIdx < draggingIdx && index >= targetInsertIdx && index < draggingIdx) {
        shiftY = rowPitch;
      }
    }

    return {
      position: isSource ? 'relative' : 'static',
      zIndex: isSource ? 30 : 1,
      transform: isSource
        ? `translate3d(0, ${dragOffsetY}px, 0) scale(1.025)`
        : `translate3d(0, ${shiftY}px, 0)`,
      transition: isSource
        ? 'box-shadow 150ms ease, border-color 150ms ease'
        : draggingIdx !== null
          ? 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)'
          : undefined,
      willChange: draggingIdx !== null ? 'transform' : undefined,
    };
  }

  function getHandleProps(index: number) {
    return {
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => handlePointerDown(e, index),
      onPointerMove: handlePointerMove,
      onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
        void handlePointerUp(e);
      },
      onPointerCancel: handlePointerCancel,
    };
  }

  return {
    listRef,
    rowRefs,
    draggingIdx,
    targetInsertIdx,
    indicatorTopPx,
    getItemStyle,
    getHandleProps,
  };
}
