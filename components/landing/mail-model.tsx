"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ArrowRight, Check, CalendarDays, ClipboardList, Pause, Play } from "lucide-react";
import "./mail-model.css";

const letters = [
  { company: "Meta", image: "meta", subject: "Interview invitation", stage: "Interview", Icon: CalendarDays },
  { company: "Stripe", image: "Stripe", subject: "Your offer from Stripe", stage: "Offer", Icon: Check },
  { company: "Figma", image: "figma", subject: "Design challenge", stage: "Assessment", Icon: ClipboardList },
];

const motionQuery = "(prefers-reduced-motion: reduce)";
function watchMotion(update: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

function Envelope() {
  return (
    <svg className="envelope-face" viewBox="0 0 400 240" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="wing" x1="0" y1="0" x2=".85" y2=".9">
          <stop stopColor="#7099ff"/><stop offset=".1" stopColor="#3968ed"/>
          <stop offset=".6" stopColor="#103fc7"/><stop offset="1" stopColor="#001e73"/>
        </linearGradient>
        <linearGradient id="fold" x1=".95" y1="0" x2="0" y2=".95">
          <stop stopColor="#527ffe"/><stop offset=".22" stopColor="#2458ed"/>
          <stop offset=".75" stopColor="#002fa7"/><stop offset="1" stopColor="#001456"/>
        </linearGradient>
        <linearGradient id="pocket" x1=".2" y1=".05" x2=".62" y2="1">
          <stop stopColor="#7097ff"/><stop offset=".12" stopColor="#3768ff"/>
          <stop offset=".46" stopColor="#1249e2"/><stop offset=".91" stopColor="#002fa7"/>
          <stop offset="1" stopColor="#00288f"/>
        </linearGradient>
        <linearGradient id="lip" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="white" stopOpacity=".92"/><stop offset="1" stopColor="#618dff" stopOpacity=".5"/>
        </linearGradient>
        <path id="pocket-shape" d="M2 218Q2 212 11 206L175 98Q200 82 225 98L389 206Q398 212 398 218Q398 238 375 238H25Q2 238 2 218Z"/>
        <filter id="pocket-shade" x="-10%" y="-30%" width="120%" height="150%">
          <feGaussianBlur stdDeviation="6"/>
        </filter>
      </defs>
      <path d="M1 16Q1 -5 18 7L201 130L382 7Q399 -5 399 16V218Q399 240 375 240H25Q1 240 1 218Z" fill="#001e78"/>
      <path d="M2 16Q2 -3 18 9L215 141L23 234Q2 231 2 215Z" fill="url(#wing)" stroke="#789fff" strokeWidth="1.6"/>
      <path d="M398 16Q398 -3 382 9L185 141L377 234Q398 231 398 215Z" fill="url(#fold)" stroke="#497cff" strokeWidth="1.6"/>
      <use href="#pocket-shape" fill="#001551" opacity=".47" transform="translate(0 -3)" filter="url(#pocket-shade)"/>
      <use href="#pocket-shape" fill="url(#pocket)" stroke="url(#lip)" strokeWidth="1.6"/>
      <path d="M20 236H380" stroke="#0034cb" strokeWidth="2"/>
      <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="8" stroke="white" fill="none">
        <path d="M175 155l13 15-13 15" opacity=".45"/>
        <path d="M193 155l13 15-13 15" opacity=".74"/>
        <path d="M211 155l13 15-13 15"/>
      </g>
    </svg>
  );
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
        onPointerMove={e => {
          if (e.pointerType !== "mouse" || reduce || stop) return;
          const rect = e.currentTarget.getBoundingClientRect();
          e.currentTarget.style.setProperty("--turn", ((e.clientX - rect.left) / rect.width - .5) * 19 + "deg");
          e.currentTarget.style.setProperty("--lift", (.5 - (e.clientY - rect.top) / rect.height) * 12 + "deg");
        }}
        onPointerLeave={e => {
          e.currentTarget.style.removeProperty("--turn");
          e.currentTarget.style.removeProperty("--lift");
        }}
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
        <svg className="flight" viewBox="0 0 600 520" fill="none" aria-hidden="true">
          <path d="M4 333C-8 205 134 181 79 257C14 326 -25 116 208 126S437 161 518 56"
            stroke="#002fa7" strokeDasharray="6 7" strokeWidth="1.5" strokeLinecap="round" opacity=".46"/>
          <path d="M479 51 565 15 537 89 515 63 503 76 504 58Z" fill="#002fa7"/>
          <path d="M504 58 565 15 515 63 503 76Z" fill="#8faeff"/>
          <path d="M515 63 565 15 537 89Z" fill="#3a66da"/>
          <path d="M503 76 515 63 520 69Z" fill="#001955"/>
          <path d="M98 40Q98 59 117 60Q98 60 98 80Q98 60 79 60Q98 59 98 40M544 269Q544 296 570 296Q544 296 544 323Q544 296 518 296Q544 296 544 269" fill="#002fa7"/>
          <path d="M567 250Q567 262 579 262Q567 262 567 274Q567 262 555 262Q567 262 567 250" fill="#8aaaff"/>
        </svg>
        <div className="mail-shadow"/>
        <div className="mail-hover">
          <div className="mail-object">
            <div className="mail-back" />
            <div className="mail-edge" />
            <div className="mail-floor" />
            {letters.map(({ company, subject, stage, image, Icon }, i) => (
              <div key={company} className="letter" data-position={(i - index + letters.length) % letters.length}>
                <div className="letter-row">
                  <Image src={"/images/landing/logos/" + image + ".png"} width={44} height={44} alt="" loading="eager" draggable={false} />
                  <div><strong>{company}</strong><span>{subject}</span></div>
                  <b><Icon aria-hidden="true"/>{stage}</b>
                </div>
              </div>
            ))}
            <Envelope />
          </div>
        </div>
      </div>
      <figcaption className="scene-controls">
        <button type="button" aria-label="Previous sample email" onClick={() => advance(-1)}><ArrowLeft/></button>
        <span aria-live={stop ? "polite" : "off"} className="sr-only">
          {letters[index].company}, {letters[index].stage}
        </span>
        <div className="progress" aria-hidden="true" key={index}>
          {letters.map((letter, i) => <i key={letter.company} data-current={index === i} />)}
        </div>
        <button type="button" aria-label="Next sample email" onClick={() => advance(1)}><ArrowRight/></button>
        <button type="button" aria-label={stop ? "Play email animation" : "Pause email animation"}
          onClick={() => setPaused(!stop)}>{stop ? <Play/> : <Pause/>}</button>
      </figcaption>
    </figure>
  );
}
