import { useEffect, useRef } from 'react';
import gsap from 'gsap';

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function usePageReveal<T extends HTMLElement>(deps: unknown[] = []) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!ref.current || prefersReducedMotion()) return;
    const context = gsap.context(() => {
      const targets = gsap.utils.toArray<HTMLElement>('[data-reveal]');
      if (targets.length) {
        gsap.from(targets, {
          y: 12,
          opacity: 0,
          duration: 0.34,
          stagger: 0.05,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        });
      }
    }, ref);
    return () => context.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

export function useEnterAnimation<T extends HTMLElement>(deps: unknown[] = []) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!ref.current || prefersReducedMotion()) return;
    const tween = gsap.fromTo(
      ref.current,
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.26, ease: 'power2.out', clearProps: 'transform,opacity' },
    );
    return () => {
      tween.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

export function CountUp({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (prefersReducedMotion()) {
      element.textContent = `${prefix}${value.toFixed(decimals)}${suffix}`;
      return;
    }
    const state = { value: 0 };
    const tween = gsap.to(state, {
      value,
      duration: 0.7,
      ease: 'power2.out',
      onUpdate: () => {
        element.textContent = `${prefix}${state.value.toFixed(decimals)}${suffix}`;
      },
    });
    return () => {
      tween.kill();
    };
  }, [value, decimals, prefix, suffix]);
  return <span ref={ref} className={`tabular ${className}`}>{`${prefix}${value.toFixed(decimals)}${suffix}`}</span>;
}
