import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

const COLORS = ['#087f63', '#d9bc76', '#15a386', '#f8f9f7', '#b7791f'];

/** Brief, CSS/motion-only celebration burst. Renders nothing when the user prefers reduced motion. */
export function Confetti({ burst }: { burst: number }) {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!burst || reduce) return;
    setActive(true);
    const t = setTimeout(() => setActive(false), 1400);
    return () => clearTimeout(t);
  }, [burst, reduce]);
  if (reduce) return null;
  const pieces = Array.from({ length: 26 }, (_, i) => ({ i, x: (Math.sin(i * 12.9898) * 43758.5453) % 1, d: ((i * 7919) % 100) / 100 }));
  return (
    <AnimatePresence>
      {active && (
        <div className="pointer-events-none fixed inset-0 z-[70] overflow-hidden" aria-hidden="true">
          {pieces.map(({ i, x, d }) => (
            <motion.span
              key={`${burst}-${i}`}
              initial={{ opacity: 1, x: '50vw', y: '45vh', scale: 0.6, rotate: 0 }}
              animate={{ opacity: [1, 1, 0], x: `${50 + (Math.abs(x) * 2 - 1) * 48}vw`, y: `${45 + d * 55}vh`, scale: 1, rotate: 360 * (i % 2 ? 1 : -1) }}
              transition={{ duration: 1.3, ease: [0.16, 1, 0.3, 1] }}
              className="absolute block h-2.5 w-2.5 rounded-sm"
              style={{ background: COLORS[i % COLORS.length], borderRadius: i % 3 === 0 ? '50%' : undefined }}
            />
          ))}
        </div>
      )}
    </AnimatePresence>
  );
}
