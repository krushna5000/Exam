"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Options = {
  active: boolean;
  onEvent: (eventType: string, description: string) => void;
};

const BLOCKED_CTRL_KEYS = new Set(["a", "c", "v", "x", "s", "p", "u", "f", "g", "r"]);
const BLOCKED_SHIFT_CTRL_KEYS = new Set(["i", "j", "c", "k", "r"]);

function shortcutLabel(e: KeyboardEvent): string | null {
  const k = e.key.toLowerCase();
  const mod = e.ctrlKey || e.metaKey;
  if (e.key === "F12" || e.key === "F5") return e.key;
  if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) return `Alt+${e.key}`;
  if (mod && e.shiftKey && BLOCKED_SHIFT_CTRL_KEYS.has(k)) return `Ctrl+Shift+${k.toUpperCase()}`;
  if (mod && BLOCKED_CTRL_KEYS.has(k)) return `Ctrl+${k.toUpperCase()}`;
  return null;
}

/**
 * Lightweight browser-side exam deterrents and local activity logging.
 * All events are passed to `onEvent` (stored locally in ExamBlob and sent on submit).
 */
export function useExamSecurity({ active, onEvent }: Options) {
  const [fullscreenSupported, setFullscreenSupported] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(true);
  const [fullscreenBlocked, setFullscreenBlocked] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const hadFullscreen = useRef(false);
  const lastEventAt = useRef<Record<string, number>>({});
  const lastHiddenAt = useRef(0);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 4000);
  }, []);

  const logThrottled = useCallback(
    (eventType: string, description: string, minGapMs = 800) => {
      const now = Date.now();
      if (now - (lastEventAt.current[eventType] ?? 0) < minGapMs) return;
      lastEventAt.current[eventType] = now;
      onEvent(eventType, description);
    },
    [onEvent]
  );

  const enterFullscreen = useCallback(async () => {
    if (typeof document === "undefined" || !document.fullscreenEnabled) return;
    try {
      await document.documentElement.requestFullscreen();
      setFullscreenBlocked(false);
    } catch {
      setFullscreenBlocked(true);
      showNotice("Browser blocked fullscreen mode. Focus and activity monitoring remain active.");
    }
  }, [showNotice]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const supported = Boolean(document.fullscreenEnabled);
    setFullscreenSupported(supported);
    const current = Boolean(document.fullscreenElement);
    setIsFullscreen(supported ? current : true);
    if (current) hadFullscreen.current = true;
  }, []);

  useEffect(() => {
    if (!active) return;

    const onFullscreenChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (fs) {
        hadFullscreen.current = true;
        setFullscreenBlocked(false);
        logThrottled("fullscreen_entered", "Entered fullscreen mode", 300);
      } else if (hadFullscreen.current) {
        logThrottled("fullscreen_exit", "Student exited fullscreen mode", 300);
        showNotice("Fullscreen mode exited. Please return to fullscreen.");
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      logThrottled("context_menu_blocked", "Right-click context menu blocked");
      showNotice("Right-click is disabled during the examination.");
    };

    const onClipboard = (e: ClipboardEvent) => {
      e.preventDefault();
      logThrottled("copy_paste_blocked", `Clipboard action (${e.type}) blocked`);
      showNotice("Copy, cut, and paste are disabled during the examination.");
    };

    const onDragStart = (e: DragEvent) => {
      e.preventDefault();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const label = shortcutLabel(e);
      if (!label) return;
      e.preventDefault();
      e.stopPropagation();
      logThrottled("shortcut_blocked", `Blocked keyboard shortcut (${label})`);
      showNotice("Keyboard shortcuts are disabled during the examination.");
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        lastHiddenAt.current = Date.now();
        logThrottled("tab_switch", "Browser tab switched or page hidden", 300);
      } else {
        logThrottled("window_focus", "Returned to examination tab", 300);
      }
    };

    const onBlur = () => {
      if (document.hidden || Date.now() - lastHiddenAt.current < 250) return;
      logThrottled("window_blur", "Examination window lost focus", 500);
      showNotice("Window focus loss has been recorded.");
    };

    const onFocus = () => {
      if (!document.hidden) {
        logThrottled("window_focus", "Examination window regained focus", 500);
      }
    };

    // Guard against accidental browser back/forward navigation
    window.history.pushState(null, "", window.location.href);
    const onPopState = () => {
      window.history.pushState(null, "", window.location.href);
      logThrottled("navigation_blocked", "Blocked browser back/forward navigation", 500);
      showNotice("Navigation away from the examination is disabled.");
    };

    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("copy", onClipboard);
    document.addEventListener("cut", onClipboard);
    document.addEventListener("paste", onClipboard);
    document.addEventListener("dragstart", onDragStart);
    window.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    window.addEventListener("popstate", onPopState);

    return () => {
      clearTimeout(noticeTimer.current);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("copy", onClipboard);
      document.removeEventListener("cut", onClipboard);
      document.removeEventListener("paste", onClipboard);
      document.removeEventListener("dragstart", onDragStart);
      window.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("popstate", onPopState);
    };
  }, [active, logThrottled, showNotice]);

  return { fullscreenSupported, isFullscreen, fullscreenBlocked, notice, enterFullscreen };
}
