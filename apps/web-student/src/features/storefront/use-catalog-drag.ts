import { useEffect, useRef, type DragEvent, type MouseEvent, type PointerEvent } from "react";

const DRAG_THRESHOLD_PX = 6;

type Gesture = {
  id: number;
  startX: number;
  startLeft: number;
  left: number;
  dragging: boolean;
  frame: number | null;
};

/** Chỉ bổ sung kéo bằng chuột; cuộn cảm ứng, trackpad và bàn phím vẫn do dải cuộn gốc xử lý. */
export function useCatalogDrag(enabled: boolean, onDrop: (rail: HTMLDivElement, left: number) => void) {
  const current = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => () => {
    const frame = current.current?.frame;
    if (frame != null) cancelAnimationFrame(frame);
  }, []);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick.current = false;
    if (!enabled || event.pointerType !== "mouse") return;
    const rail = event.currentTarget;
    // Để trình duyệt tự kéo tay nắm của thanh cuộn, nếu hệ điều hành có hiển thị.
    if (event.target === rail && rail.offsetHeight > rail.clientHeight &&
        event.clientY >= rail.getBoundingClientRect().top + rail.clientTop + rail.clientHeight) return;
    const target = event.target as Element;
    current.current = {
      id: event.pointerId, startX: event.clientX, startLeft: rail.scrollLeft, left: rail.scrollLeft, dragging: false, frame: null,
    };
    // Giữ đích ban đầu để một cú nhấp vẫn đi tới đúng nút/link; khi kéo ra ngoài dải vẫn nhận move/up.
    target.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const gesture = current.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    const rail = event.currentTarget;
    const dx = event.clientX - gesture.startX;
    if (!gesture.dragging) {
      if (Math.abs(dx) < DRAG_THRESHOLD_PX) return;
      gesture.dragging = true;
      rail.dataset.dragging = "true";
    }
    event.preventDefault();
    gesture.left = gesture.startLeft - dx;
    if (gesture.frame === null) {
      gesture.frame = requestAnimationFrame(() => {
        rail.scrollLeft = gesture.left;
        gesture.frame = null;
      });
    }
  }

  function finish(event: PointerEvent<HTMLDivElement>, cancelled: boolean) {
    const gesture = current.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    current.current = null; // pointerup/cancel tự nhả capture, sau đó trình duyệt gửi lostpointercapture.
    if (gesture.frame !== null) cancelAnimationFrame(gesture.frame);
    if (!gesture.dragging) return;
    const rail = event.currentTarget;
    const left = gesture.startLeft - (event.clientX - gesture.startX);
    if (!cancelled) rail.scrollLeft = left;
    delete rail.dataset.dragging;
    suppressClick.current = true;
    if (!cancelled) onDrop(rail, left);
  }

  return {
    onPointerDown, onPointerMove,
    onPointerUp: (event: PointerEvent<HTMLDivElement>) => finish(event, false),
    onPointerCancel: (event: PointerEvent<HTMLDivElement>) => finish(event, true),
    onLostPointerCapture: (event: PointerEvent<HTMLDivElement>) => finish(event, true),
    onDragStartCapture: (event: DragEvent<HTMLDivElement>) => {
      if (current.current) event.preventDefault(); // Chặn ảnh/liên kết ma cả trước khi vượt ngưỡng.
    },
    onClickCapture: (event: MouseEvent<HTMLDivElement>) => {
      if (!suppressClick.current || event.detail === 0) return;
      suppressClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
