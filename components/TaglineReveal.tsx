import { useEffect, useRef, useState } from "react";

const LINES = [
  ["灯", "亮起", "之前，"],
  ["没有人", "知道", "这一层", "是什么", "颜色。"],
];

export function TaglineReveal() {
  const ref = useRef<HTMLElement>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setActive(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setActive(true);
          observer.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  let order = 0;
  return (
    <section ref={ref} className="mt-16 border-y border-[var(--site-border)] py-12 sm:mt-20 sm:py-16" aria-label="一层的灯">
      <p className="eyebrow">一层的灯</p>
      <p
        className="heading-3 mt-4 max-w-[680px]"
        aria-label="灯亮起之前，没有人知道这一层是什么颜色。"
      >
        {LINES.map((line, lineIndex) => (
          <span key={lineIndex} className="block" aria-hidden="true">
            {line.map((word) => {
              const delay = Math.min(order * 55, 400);
              order += 1;
              return (
                <span
                  key={`${lineIndex}-${word}`}
                  className={`tagline-word ${active ? "tagline-word-on" : ""}`}
                  style={{ transitionDelay: `${delay}ms` }}
                >
                  {word}
                </span>
              );
            })}
          </span>
        ))}
      </p>
    </section>
  );
}
