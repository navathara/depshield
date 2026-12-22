"use client";

import { useEffect, useRef } from "react";

function modeFor(el: Element): string {
  if (el.closest("input, textarea, pre, code, .selectable")) return "text";
  if (el.closest("button:disabled")) return "default";
  if (el.closest('[role="tab"], [data-pill]')) return "tab";
  if (el.closest("[data-row]")) return "row";
  if (el.closest("button, a, label")) return "button";
  return "default";
}

/** Ambient backdrop, card spotlight and cursor. Writes straight to the DOM: no React renders on pointer movement. */
export function Fx() {
  const root = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fine = matchMedia("(hover: hover) and (pointer: fine)");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let teardown = () => {};

    const setup = () => {
      teardown();
      teardown = () => {};
      if (!fine.matches || reduced.matches) return;

      const host = root.current!;
      let x = 0, y = 0, rx = 0, ry = 0, frame = 0, last = 0, seen = false;
      let target: Element | null = null;
      let dirty = false;

      const tick = (now: number) => {
        const k = 1 - Math.pow(0.76, Math.min(now - last, 50) / 16.7);
        last = now;
        rx += (x - rx) * k;
        ry += (y - ry) * k;
        dot.current!.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        ring.current!.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
        if (dirty && target) {
          dirty = false;
          host.dataset.cursorMode = modeFor(target);
          const card = target.closest<HTMLElement>("[data-spot]");
          if (card) {
            const box = card.getBoundingClientRect();
            card.style.setProperty("--mx", `${x - box.left}px`);
            card.style.setProperty("--my", `${y - box.top}px`);
          }
        }
        frame = Math.abs(x - rx) + Math.abs(y - ry) > 0.1 ? requestAnimationFrame(tick) : 0;
      };

      const move = (e: PointerEvent) => {
        if (e.pointerType === "touch") return hide();
        x = e.clientX;
        y = e.clientY;
        target = e.target as Element;
        dirty = true;
        if (!seen) {
          seen = true;
          rx = x;
          ry = y;
          document.documentElement.classList.add("has-cursor");
        }
        if (!frame) {
          last = performance.now();
          frame = requestAnimationFrame(tick);
        }
      };
      const hide = () => {
        seen = false;
        delete host.dataset.cursorMode;
        document.documentElement.classList.remove("has-cursor");
      };
      const down = () => (host.dataset.cursorDown = "");
      const up = () => delete host.dataset.cursorDown;

      addEventListener("pointermove", move, { passive: true });
      addEventListener("pointerdown", down, { passive: true });
      addEventListener("pointerup", up, { passive: true });
      document.documentElement.addEventListener("pointerleave", hide);
      addEventListener("blur", hide);
      teardown = () => {
        cancelAnimationFrame(frame);
        removeEventListener("pointermove", move);
        removeEventListener("pointerdown", down);
        removeEventListener("pointerup", up);
        document.documentElement.removeEventListener("pointerleave", hide);
        removeEventListener("blur", hide);
        hide();
      };
    };

    setup();
    fine.addEventListener("change", setup);
    reduced.addEventListener("change", setup);
    return () => {
      teardown();
      fine.removeEventListener("change", setup);
      reduced.removeEventListener("change", setup);
    };
  }, []);

  return (
    <div ref={root} aria-hidden>
      <div className="ambient" />
      <div className="grain" />
      <div ref={dot} className="cursor-dot" />
      <div ref={ring} className="cursor-ring">
        <span><i /><i /><i /><i /></span>
      </div>
    </div>
  );
}
