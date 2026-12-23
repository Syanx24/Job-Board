"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { BrandLogo } from "../brand-logo";
import { AccessLink } from "./access-link";

const links = [
  ["how-it-works", "How it works"],
  ["preview", "Board preview"],
  ["faqs", "FAQs"],
];

export function LandingNavbar() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) setActive(entry.target.id);
        else setActive(previous => previous === entry.target.id ? "" : previous);
      }
    }, { rootMargin: "-18% 0px -60%" });
    for (const [id] of links) {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!header.current?.contains(event.target as Node)) setOpen(false);
    }
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  return (
    <header className="site-header" ref={header}>
      <div className="wrap site-row">
        <BrandLogo href="#top" iconSize={34} />
        <div className="site-actions">
          <AccessLink href="/sign-in" className="action sign-in">Sign in <ArrowUpRight size={17}/></AccessLink>
          <button type="button" aria-expanded={open} ref={trigger}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-controls="site-nav" className="menu-toggle"
            onClick={() => setOpen(value => !value)}>
            {open ? <X/> : <Menu/>}
          </button>
        </div>
        <nav id="site-nav" data-open={open} aria-label="Main navigation">
          {links.map(([id, label]) => (
            <a key={id} href={"#" + id} aria-current={active === id ? "location" : undefined}
              onClick={() => setOpen(false)}>{label}</a>
          ))}
          <Link href="/privacy" className="small-link">Privacy</Link>
          <Link href="/terms" className="small-link">Terms</Link>
        </nav>
      </div>
    </header>
  );
}
