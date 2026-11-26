import { useEffect, useRef, useState } from "react";

/** Direct transforms keep pointer animation out of React's render loop. */
export default function CursorCompanion() {
  const [enabled, setEnabled] = useState(() => {
    try {
      return localStorage.getItem("campus-cursor-fx") !== "off";
    } catch {
      return true;
    }
  });
  const [restricted, setRestricted] = useState(false);
  const pet = useRef<HTMLDivElement>(null);
  const trail = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const media = window.matchMedia?.(
      "(prefers-reduced-motion: reduce), (pointer: coarse)",
    );
    const update = () => setRestricted(media?.matches ?? false);
    update();
    media?.addEventListener("change", update);
    return () => media?.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    const sprite = pet.current;
    const particles = trail.current;
    if (!sprite || !particles || !enabled || restricted) return;
    let frame = 0;
    let timer = 0;
    let initialized = false;
    let x = 0,
      y = 0,
      targetX = 0,
      targetY = 0;
    const points = Array.from({ length: 4 }, () => ({ x: 0, y: 0 }));
    const dots = Array.from(particles.children) as HTMLElement[];
    let previousFrame = 0;
    function draw(timestamp: number) {
      const delta = previousFrame
        ? Math.min(32, timestamp - previousFrame)
        : 16.67;
      previousFrame = timestamp;
      const follow = 1 - Math.exp(-delta / 65);
      const trailFollow = 1 - Math.exp(-delta / 52);
      x += (targetX - x) * follow;
      y += (targetY - y) * follow;
      sprite!.style.transform = `translate3d(${x + 19}px,${y + 17}px,0)`;
      points.forEach((point, i) => {
        const target = i ? points[i - 1] : { x, y };
        point.x += (target.x - point.x) * trailFollow;
        point.y += (target.y - point.y) * trailFollow;
        dots[i].style.transform =
          `translate3d(${point.x + 47}px,${point.y + 45}px,0)`;
      });
      if (
        Math.abs(targetX - points[3].x) + Math.abs(targetY - points[3].y) >
        0.2
      )
        frame = requestAnimationFrame(draw);
      else frame = 0;
    }
    function move(event: PointerEvent) {
      if (event.pointerType === "touch") {
        hide();
        return;
      }
      targetX = Math.min(event.clientX, window.innerWidth - 170);
      targetY = Math.min(event.clientY, window.innerHeight - 130);
      if (!initialized) {
        x = targetX;
        y = targetY;
        points.forEach((p) => {
          p.x = x;
          p.y = y;
        });
        initialized = true;
      }
      sprite!.style.opacity = "1";
      particles!.style.opacity = "1";
      const interactive =
        event.target instanceof Element
          ? event.target.closest("button,a,input,textarea,select")
          : null;
      sprite!.classList.toggle("is-hovering", !!interactive);
      if (label.current)
        label.current.textContent = interactive?.matches("input,textarea")
          ? "TYPE"
          : interactive
            ? "LET’S GO"
            : "PLAYER 1";
      if (!frame) frame = requestAnimationFrame(draw);
    }
    function hide() {
      sprite!.style.opacity = "0";
      particles!.style.opacity = "0";
      cancelAnimationFrame(frame);
      frame = 0;
      initialized = false;
      previousFrame = 0;
    }
    function key(event: KeyboardEvent) {
      if (event.key === "Tab") hide();
    }
    function click() {
      sprite!.classList.remove("is-clicking");
      void sprite!.offsetWidth;
      sprite!.classList.add("is-clicking");
      window.clearTimeout(timer);
      timer = window.setTimeout(
        () => sprite!.classList.remove("is-clicking"),
        360,
      );
    }
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", click, { passive: true });
    window.addEventListener("blur", hide);
    window.addEventListener("keydown", key);
    document.documentElement.addEventListener("pointerleave", hide);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      hide();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", click);
      window.removeEventListener("blur", hide);
      window.removeEventListener("keydown", key);
      document.documentElement.removeEventListener("pointerleave", hide);
    };
  }, [enabled, restricted]);
  function toggle() {
    setEnabled((value) => {
      try {
        localStorage.setItem("campus-cursor-fx", value ? "off" : "on");
      } catch {
        /* Preference remains available for this visit. */
      }
      return !value;
    });
  }
  return (
    <>
      <div
        ref={trail}
        className="cursor-trail"
        aria-hidden="true"
        hidden={!enabled || restricted}
      >
        <i />
        <i />
        <i />
        <i />
      </div>
      <div
        ref={pet}
        className="mouse-tracker global-pointer"
        aria-hidden="true"
        hidden={!enabled || restricted}
      >
        <div className="cursor-art">
          <i className="cursor-character" />
          <b className="cursor-click-ring" />
          <span ref={label}>PLAYER 1</span>
        </div>
      </div>
      <button
        className="cursor-toggle"
        aria-label="Mouse animation"
        aria-pressed={enabled && !restricted}
        disabled={restricted}
        onClick={toggle}
      >
        <span />
        {restricted
          ? "Reduced motion / touch"
          : `Cursor FX: ${enabled ? "ON" : "OFF"}`}
      </button>
    </>
  );
}
