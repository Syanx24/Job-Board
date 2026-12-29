"use client";

import { useEffect, useRef, useState } from "react";
import {
  DndContext, DragOverlay, MouseSensor, TouchSensor, KeyboardSensor,
  closestCenter, useDraggable, useDroppable, useSensor, useSensors,
} from "@dnd-kit/core";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, ArrowRightLeft, Calendar, GripVertical, Play, RotateCcw, Square } from "lucide-react";
import { APPLICATION_STATUSES, STATUS_LABELS, type ApplicationStatus } from "@/lib/status";
import { cn } from "@/lib/utils";
import { MoveStageSheet } from "@/components/board/move-stage-sheet";
import { BOARD_COLUMN_STYLES } from "@/components/board/board-theme";

const stages = APPLICATION_STATUSES.filter(stage => stage !== "campus_drive");
type Sample = {
  company: string;
  role: string;
  status: ApplicationStatus;
  time?: string;
};

const initial: Sample[] = [
  { company: "Airbnb", role: "Backend Engineer", status: "applied" },
  { company: "PostHog", role: "Full Stack Engineer", status: "applied" },
  { company: "Raycast", role: "Platform Engineer", status: "applied" },
  { company: "Figma", role: "Product Designer", status: "assessment", time: "Wed 5 PM" },
  { company: "Stripe", role: "Backend Intern", status: "assessment", time: "Fri 11 AM" },
  { company: "Linear", role: "Product Engineer", status: "interview", time: "Thu 10 AM" },
  { company: "Notion", role: "Frontend Engineer", status: "interview", time: "Mon 2 PM" },
  { company: "Vercel", role: "Design Engineer", status: "offer" },
  { company: "Datadog", role: "Software Engineer", status: "rejected" },
  { company: "Cloudflare", role: "Systems Engineer", status: "rejected" },
  { company: "Founders Fund", role: "Choose a stage", status: "needs_review" },
  { company: "Ramp", role: "Choose a stage", status: "needs_review" },
];

const sequence: Sample[] = [
  { ...initial[0], status: "assessment", time: "Tue 11 AM" },
  { ...initial[0], status: "interview", time: "Fri 2 PM" },
  { ...initial[0], status: "offer" },
];

function Contents({ card }: { card: Sample }) {
  return (
    <>
      <strong>{card.company}</strong>
      <span>{card.role}</span>
      {card.time && <small className={BOARD_COLUMN_STYLES[card.status].countBg}><Calendar size={13}/>{card.time}</small>}
    </>
  );
}

function SampleCard({ card, choose, moving }: {
  card: Sample; choose: () => void; moving: boolean;
}) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: card.company });
  const reduced = useReducedMotion();
  return (
    <motion.div layoutId={reduced ? undefined : "sample-" + card.company}
      transition={{ type:"spring", stiffness:290, damping:29 }}
      className={cn("sample-card rounded-2xl border bg-white", BOARD_COLUMN_STYLES[card.status].cardBorder)}
      ref={setNodeRef} data-moving={moving} data-drag={isDragging}>
      <button type="button" className="sample-select" aria-label={"Move " + card.company}
        onClick={choose} aria-haspopup="dialog">
        <Contents card={card}/><ArrowRightLeft size={15} />
      </button>
      <button className="sample-grip" type="button" {...attributes} {...listeners}
        aria-label={"Drag " + card.company}><GripVertical size={18}/></button>
    </motion.div>
  );
}

function Column({ stage, cards, children }: {
  stage: ApplicationStatus; cards: number; children: React.ReactNode;
}) {
  const { isOver, setNodeRef } = useDroppable({ id:stage });
  const theme = BOARD_COLUMN_STYLES[stage];
  return (
    <div ref={setNodeRef} className="sample-column" data-over={isOver}>
      <h3 className={`border-b-2 ${theme.border}`}>
        <i className={theme.dot} aria-hidden="true" />
        {STATUS_LABELS[stage]}
        <span className={theme.countBg}>{cards}</span>
      </h3>
      {children}
      {!cards && <span className="demo-drop">Drop card here</span>}
    </div>
  );
}

export function DemoBoard() {
  const [cards, setCards] = useState(initial);
  const [drag, setDrag] = useState<Sample>();
  const [selected, setSelected] = useState<Sample>();
  const [step, setStep] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const viewport = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 6 } }),
    useSensor(KeyboardSensor)
  );

  const counts = Object.fromEntries(APPLICATION_STATUSES.map(status => [
    status, cards.filter(card => card.status === status).length,
  ])) as Record<ApplicationStatus, number>;

  useEffect(() => {
    const node = viewport.current!;
    const measure = () => {
      const start = node.scrollLeft < 2;
      const end = node.scrollLeft + node.clientWidth >= node.scrollWidth - 2;
      setEdge(prev => prev.start === start && prev.end === end ? prev : { start, end });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    node.addEventListener("scrollend", measure);
    node.addEventListener("scroll", measure);
    return () => {
      observer.disconnect();
      node.removeEventListener("scrollend", measure);
      node.removeEventListener("scroll", measure);
    };
  }, []);

  function move(card: Sample, stage: ApplicationStatus, time?: string) {
    const updated = { ...card, status: stage, time };
    setCards(previous => [updated, ...previous.filter(item => item.company !== card.company)]);
    setMessage(card.company + " moved to " + STATUS_LABELS[stage]);
    const node = viewport.current;
    if (!node) return;
    const column = node.children[stages.findIndex(item => item === stage)];
    const box = column?.getBoundingClientRect();
    const view = node.getBoundingClientRect();
    if (box && (box.left < view.left || box.right > view.right)) {
      node.scrollBy({ left:box.left - view.left });
    }
  }

  useEffect(() => {
    if (step === null) return;
    const timer = setTimeout(() => {
      const next = sequence[step];
      move(next, next.status, next.time);
      setStep(step === sequence.length - 1 ? null : step + 1);
    }, 1550);
    return () => clearTimeout(timer);
  }, [step]);

  function reset(play: boolean) {
    setCards(initial);
    setStep(play ? 0 : null);
    setMessage(play ? "Airbnb starts in Applied" : "");
    viewport.current?.scrollTo({ left:0 });
  }

  function scroll(direction: number) {
    const node = viewport.current!;
    const width = node.children[1].getBoundingClientRect().left - node.children[0].getBoundingClientRect().left;
    node.scrollBy({ left: width * direction });
  }

  return (
    <section className="wrap section-space preview" id="preview">
      <div className="demo-title">
        <div>
          <h2>Every application, in the right column.</h2>
          <p>Drag a card or tap it to change its stage. Try it here with sample applications.</p>
        </div>
        <div className="demo-actions">
          {cards !== initial && <button className="reset" onClick={() => reset(false)} aria-label="Reset demo"><RotateCcw size={18}/></button>}
          <button className="action primary" onClick={() => step === null ? reset(true) : setStep(null)}>
            {step === null ? <><Play size={15} fill="currentColor"/>Play demo</> : <><Square size={14} fill="currentColor"/>Stop demo</>}
          </button>
        </div>
      </div>
      <div className="demo-status">
        <span aria-live="polite">{message || "Active pipeline"}</span>
        {!(edge.start && edge.end) && <div>
          <button disabled={edge.start} onClick={() => scroll(-1)} aria-label="Previous column"><ArrowLeft size={18}/></button>
          <button disabled={edge.end} onClick={() => scroll(1)} aria-label="Next column"><ArrowRight size={18}/></button>
        </div>}
      </div>
      <DndContext id="demo-board-dnd" collisionDetection={closestCenter} sensors={sensors}
        onDragStart={({active}) => {
          setStep(null);
          setDrag(cards.find(card => card.company === active.id));
        }}
        onDragCancel={() => setDrag(undefined)}
        onDragEnd={({over}) => {
          if (over && drag && over.id !== drag.status) move(drag, over.id as ApplicationStatus);
          setDrag(undefined);
        }}>
        <div ref={viewport} className="sample-board" data-dragging={!!drag}>
          {stages.map(stage => (
            <Column key={stage} stage={stage} cards={counts[stage]}>
              {cards.filter(card => card.status === stage).map(card => (
                <SampleCard key={card.company} card={card} moving={step !== null && card.company === "Airbnb"}
                  choose={() => { setStep(null); setSelected(card); }}/>
              ))}
            </Column>
          ))}
        </div>
        <DragOverlay>{drag && <div className="sample-card demo-overlay"><Contents card={drag}/></div>}</DragOverlay>
      </DndContext>
        {selected && <MoveStageSheet open onOpenChange={open => { if (!open) setSelected(undefined); }}
          company={selected.company} currentStatus={selected.status} stageCounts={counts}
          visibleStatuses={stages} onSelectStage={stage => move(selected, stage)}/>}
    </section>
  );
}
