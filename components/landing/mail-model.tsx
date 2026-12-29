"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ArrowRight, MailCheck, Pause, Play } from "lucide-react";
import { STATUS_LABELS } from "@/lib/status";
import { BOARD_COLUMN_STYLES } from "@/components/board/board-theme";
import "./mail-model.css";

const letters = [
  { company: "Meta", image: "meta", subject: "Interview invitation", stage: "interview", path: "M650 52C530 52 530 111 410 111" },
  { company: "Stripe", image: "Stripe", subject: "Your offer from Stripe", stage: "offer", path: "M170 52C290 52 290 111 410 111" },
  { company: "Figma", image: "figma", subject: "Design challenge", stage: "assessment", path: "M185 202C299 202 290 111 410 111" },
  { company: "Vercel", image: "vercel", subject: "Application received", stage: "applied", path: "M635 202C521 202 530 111 410 111" },
] as const;

const motionQuery = "(prefers-reduced-motion: reduce)";
function watchMotion(update: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

export function MailModel() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState<boolean | null>(null);
  const [visible, setVisible] = useState(false);
  const reduce = useSyncExternalStore(watchMotion,
    () => window.matchMedia(motionQuery).matches, () => false);
  const stop = paused ?? reduce;
  const figure = useRef<HTMLElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let onscreen = false;
    const update = () => setVisible(onscreen && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      onscreen = entry.isIntersecting;
      update();
    });
    observer.observe(figure.current!);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  useEffect(() => {
    if (stop || !visible) return;
    const timer = window.setInterval(() => setIndex(i => (i + 1) % letters.length), 4800);
    return () => window.clearInterval(timer);
  }, [stop, visible]);

  function advance(delta: number) {
    setPaused(true);
    setIndex(i => (i + delta + letters.length) % letters.length);
  }

  return (
    <figure className="mail-stage" ref={figure} aria-label="Sample recruiter emails"
      data-rest={stop || !visible} onKeyDown={e => {
        if (e.key === "ArrowLeft") advance(-1);
        if (e.key === "ArrowRight") advance(1);
      }}>
      <div className="mail-space"
        onTouchStart={e => {
          touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={e => {
          if (!touch.current) return;
          const x = e.changedTouches[0].clientX - touch.current.x;
          const y = e.changedTouches[0].clientY - touch.current.y;
          if (Math.abs(x) > Math.max(36, Math.abs(y))) advance(x < 0 ? 1 : -1);
          touch.current = null;
        }}>
        <svg className="mail-routes" viewBox="0 0 820 250" preserveAspectRatio="none" fill="none" aria-hidden="true">
          {letters.map(({ path, stage }, i) => (
            <path key={stage} d={path} data-stage={stage} data-current={index === i} />
          ))}
        </svg>
        {letters.map(({ company, stage, image, subject }, i) => (
          <div key={company} className="mail-tag" data-stage={stage} data-current={index === i}>
            <div className="mail-logo">
              <Image src={`/images/landing/logos/${image}.png`} alt={company}
                width={image === "Stripe" ? 112 : 56} height={56} loading="eager" draggable={false} />
            </div>
            <span className={BOARD_COLUMN_STYLES[stage].countBg}>
              <i className={BOARD_COLUMN_STYLES[stage].dot} />
              {STATUS_LABELS[stage]}
            </span>
            <span className="sr-only">{subject}</span>
          </div>
        ))}
        <div className="mail-center" aria-hidden="true">
          <svg className="mail-sparks" viewBox="0 0 170 150" fill="none">
            <path d="M24 30Q24 46 8 46Q24 46 24 62Q24 46 40 46Q24 46 24 30M142 4Q142 26 120 26Q142 26 142 48Q142 26 164 26Q142 26 142 4" fill="#FBBF24"/>
            <path d="M154 54Q154 63 145 63Q154 63 154 72Q154 63 163 63Q154 63 154 54" fill="#F59E0B"/>
          </svg>
          <div className="inbox" key={index}><MailCheck strokeWidth={2.25} /></div>
          <div className="incoming" key={letters[index].stage} data-stage={letters[index].stage}>
            <strong>{letters[index].company}</strong>
            {letters[index].subject}
          </div>
        </div>
      </div>
      <figcaption className="scene-controls">
        <button type="button" aria-label="Previous sample email" onClick={() => advance(-1)}><ArrowLeft/></button>
        <span aria-live={stop ? "polite" : "off"} className="sr-only">
          {letters[index].company}, {STATUS_LABELS[letters[index].stage]}
        </span>
        <button type="button" aria-label={stop ? "Play email animation" : "Pause email animation"}
          onClick={() => setPaused(!stop)} className="sync-label">
          <i/>Sync inbox{stop ? <Play/> : <Pause/>}
        </button>
        <button type="button" aria-label="Next sample email" onClick={() => advance(1)}><ArrowRight/></button>
      </figcaption>
    </figure>
  );
}
