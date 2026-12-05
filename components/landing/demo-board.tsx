"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
  type Modifier,
} from "@dnd-kit/core";
import {
  Calendar,
  Clock,
  GripVertical,
  Hand,
  HelpCircle,
  Mail,
  MousePointerClick,
  RotateCcw,
} from "lucide-react";
import {
  APPLICATION_STATUSES,
  STATUS_LABELS,
  type ApplicationStatus,
} from "@/lib/status";

const DEMO_STATUSES: readonly ApplicationStatus[] = APPLICATION_STATUSES.filter(
  (status) => status !== "campus_drive"
);
import { BOARD_COLUMN_STYLES as COLUMN_STYLES } from "@/components/board/board-theme";
import { cn } from "@/lib/utils";

interface DemoCard {
  id: string;
  company: string;
  role: string;
  status: ApplicationStatus;
  threadId: string;
  dateTime?: string;
  updatedText: string;
}

const INITIAL_DEMO_CARDS: DemoCard[] = [
  {
    id: "demo-airbnb",
    company: "Airbnb",
    role: "Backend Engineer",
    status: "applied",
    updatedText: "Updated 2h ago",
    threadId: "18e47a98b2c1",
  },
  {
    id: "demo-posthog",
    company: "PostHog",
    role: "Full Stack Engineer",
    status: "applied",
    updatedText: "Updated 1d ago",
    threadId: "18e47b12d3e4",
  },
  {
    id: "demo-raycast",
    company: "Raycast",
    role: "Platform Engineer",
    status: "applied",
    updatedText: "Updated 3d ago",
    threadId: "18e47c34f5a6",
  },
  {
    id: "demo-figma",
    company: "Figma",
    role: "Product Designer",
    status: "assessment",
    dateTime: "Wed 5 PM",
    updatedText: "Updated 4h ago",
    threadId: "18e47d56a7b8",
  },
  {
    id: "demo-stripe",
    company: "Stripe",
    role: "Backend Intern",
    status: "assessment",
    dateTime: "Fri 11 PM",
    updatedText: "Updated 6h ago",
    threadId: "18e47e78b9c0",
  },
  {
    id: "demo-linear",
    company: "Linear",
    role: "Product Engineer",
    status: "interview",
    dateTime: "Thu 10 AM",
    updatedText: "Updated 2h ago",
    threadId: "18e47f90c1d2",
  },
  {
    id: "demo-notion",
    company: "Notion",
    role: "Frontend Engineer",
    status: "interview",
    dateTime: "Mon 2 PM",
    updatedText: "Updated 1d ago",
    threadId: "18e48012d3e4",
  },
  {
    id: "demo-vercel",
    company: "Vercel",
    role: "Design Engineer",
    status: "offer",
    updatedText: "Updated 5h ago",
    threadId: "18e48134e5f6",
  },
  {
    id: "demo-datadog",
    company: "Datadog",
    role: "Software Engineer",
    status: "rejected",
    updatedText: "Updated 4d ago",
    threadId: "18e48256f7a8",
  },
  {
    id: "demo-cloudflare",
    company: "Cloudflare",
    role: "Systems Engineer",
    status: "rejected",
    updatedText: "Updated 6d ago",
    threadId: "18e48378a9b0",
  },
  {
    id: "demo-founders",
    company: "Founders Fund",
    role: "Drag to confirm stage",
    status: "needs_review",
    updatedText: "Updated 30 min ago",
    threadId: "18e48490b1c2",
  },
  {
    id: "demo-ramp",
    company: "Ramp",
    role: "Drag to confirm stage",
    status: "needs_review",
    updatedText: "Updated 3h ago",
    threadId: "18e48512c3d4",
  },
];

function CardBody({ card }: { card: DemoCard }) {
  return (
    <>
      <div className="flex min-w-0 items-start justify-between gap-1.5">
        <p className="text-sm font-bold leading-tight text-[#111827] max-md:min-w-0 max-md:flex-1 max-md:truncate">
          {card.company}
        </p>
        <div className="flex shrink-0 items-center gap-1">
          <a
            href={`https://mail.google.com/mail/u/0/#inbox/${card.threadId}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            title="Open email in Gmail"
            className="rounded p-0.5 text-[#94A3B8] transition-colors hover:bg-[#F3F4F6] hover:text-[#1D4ED8]"
          >
            <Mail className="h-3.5 w-3.5" />
            <span className="sr-only">Open email in Gmail</span>
          </a>
          {card.status === "needs_review" ? (
            <div
              className="group/help relative flex items-center cursor-help"
              aria-label="AI wasn't sure. Drag each card to the right stage."
            >
              <HelpCircle className="h-4 w-4 text-amber-600 transition-colors hover:text-amber-700" />
              <div className="pointer-events-none absolute right-0 top-full z-50 mt-1 hidden whitespace-nowrap rounded-md bg-[#111827] px-2 py-1 text-[11px] font-normal text-white shadow-lg group-hover/help:block">
                AI wasn&apos;t sure. Drag each card to the right stage.
              </div>
            </div>
          ) : (
            <GripVertical className="h-3.5 w-3.5 text-[#CBD5E1]" />
          )}
        </div>
      </div>

      <p className="-mt-1 text-xs text-[#6B7280] max-md:min-w-0 max-md:truncate">
        {card.role}
      </p>

      {card.dateTime && card.status === "assessment" && (
        <div className="mt-0.5 flex min-w-0 max-w-full items-center gap-1.5 rounded-lg bg-violet-50 px-2 py-0.5 text-[10.5px] font-medium text-violet-700 max-md:gap-1 max-md:px-1.5">
          <Calendar className="h-3 w-3 shrink-0 text-violet-600" />
          <span className="whitespace-nowrap">Assessment: {card.dateTime}</span>
        </div>
      )}

      {card.dateTime && card.status === "interview" && (
        <div className="mt-0.5 flex min-w-0 max-w-full items-center gap-1.5 rounded-lg bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-900 max-md:gap-1 max-md:px-1.5">
          <Calendar className="h-3 w-3 shrink-0 text-amber-600" />
          <span className="whitespace-nowrap">Interview: {card.dateTime}</span>
        </div>
      )}

      <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-[#6B7280] max-md:gap-1">
        <Clock className="h-3 w-3 shrink-0 text-[#9CA3AF]" />
        <span className="whitespace-nowrap max-md:truncate">
          {card.updatedText}
        </span>
      </div>
    </>
  );
}

function DraggableDemoCard({
  card,
  isOverlay = false,
  isHiddenByDemo = false,
  flipOffsetY,
  isFlipGliding = false,
}: {
  card: DemoCard;
  isOverlay?: boolean;
  isHiddenByDemo?: boolean;
  flipOffsetY?: number;
  isFlipGliding?: boolean;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: card.id,
    disabled: isOverlay,
  });

  let style: CSSProperties | undefined;

  if (!isDragging && !isOverlay && flipOffsetY !== undefined) {
    style = {
      transform: isFlipGliding
        ? "translate3d(0px, 0px, 0)"
        : `translate3d(0px, ${flipOffsetY}px, 0)`,
      transition: isFlipGliding
        ? "transform 650ms cubic-bezier(0.22, 1, 0.36, 1)"
        : "none",
    };
  }

  const theme = COLUMN_STYLES[card.status];

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      data-demo-card={card.id}
      style={style}
      {...(isOverlay ? {} : listeners)}
      {...(isOverlay ? {} : attributes)}
      className={cn(
        "flex cursor-grab touch-none flex-col gap-2.5 rounded-2xl border bg-white p-3.5 shadow-2xs transition-all select-none active:cursor-grabbing max-md:p-3",
        theme.cardBorder,
        isDragging && "border-dashed opacity-30",
        isHiddenByDemo && "border-dashed opacity-20",
        isOverlay && "rotate-1 shadow-xl ring-2 ring-[#1D4ED8]/20"
      )}
    >
      <CardBody card={card} />
    </div>
  );
}

function DroppableDemoColumn({
  status,
  cards,
  ghostCardIds,
  forceHighlight,
  siblingOffsets,
  isFlipGliding,
}: {
  status: ApplicationStatus;
  cards: DemoCard[];
  ghostCardIds: Set<string>;
  forceHighlight: boolean;
  siblingOffsets: Record<string, number>;
  isFlipGliding: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const theme = COLUMN_STYLES[status];

  return (
    <div
      ref={setNodeRef}
      data-demo-column={status}
      className={cn(
        "flex min-h-[520px] flex-col gap-2.5 rounded-2xl p-1.5 transition-all duration-300",
        (isOver || forceHighlight) &&
          "bg-blue-50/70 ring-2 ring-[#1D4ED8]/25 ring-inset"
      )}
    >
      <div
        data-demo-column-header={status}
        className={cn(
          "flex min-w-0 items-center gap-2 border-b-2 px-2 pb-2 max-md:gap-1.5 max-md:px-1.5",
          theme.border
        )}
      >
        <span className={cn("h-2 w-2 shrink-0 rounded-full", theme.dot)} />
        <span className="text-sm font-bold tracking-[0.025em] text-[#111827] max-md:whitespace-nowrap max-md:text-[13px]">
          {STATUS_LABELS[status]}
        </span>
        <span
          className={cn(
            "flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold",
            theme.countBg
          )}
        >
          {cards.length}
        </span>
        {status === "needs_review" && (
          <div
            className="group/col-help relative ml-auto flex shrink-0 items-center cursor-help"
            aria-label="AI wasn't sure. Drag each card to the right stage."
          >
            <HelpCircle className="h-3.5 w-3.5 text-amber-600 transition-colors hover:text-amber-700" />
            <div className="pointer-events-none absolute right-0 top-full z-50 mt-1 hidden whitespace-nowrap rounded-md bg-[#111827] px-2 py-1 text-[11px] font-normal text-white shadow-lg group-hover/col-help:block">
              AI wasn&apos;t sure. Drag each card to the right stage.
            </div>
          </div>
        )}
      </div>

      {cards.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-[#E5E7EB] p-4 text-center">
          <span className="text-xs text-[#9CA3AF]">Drop card here</span>
        </div>
      ) : (
        cards.map((card) => (
          <DraggableDemoCard
            key={card.id}
            card={card}
            isHiddenByDemo={ghostCardIds.has(card.id)}
            flipOffsetY={siblingOffsets[card.id]}
            isFlipGliding={isFlipGliding}
          />
        ))
      )}

      {/* Invisible drop slot marker at the bottom of the column */}
      <div data-demo-drop-slot={status} className="h-1 w-full" />
    </div>
  );
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface ReverseFlightItem {
  card: DemoCard;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  width: number;
}

interface PendingFlipSnapshot {
  [id: string]: {
    x: number;
    y: number;
    width: number;
    card: DemoCard;
  };
}

type AutoDemoState =
  | { phase: "idle" }
  | {
      phase: "enter" | "approach" | "grab" | "glide";
      startX: number;
      startY: number;
      endX: number;
      endY: number;
      width: number;
      height: number;
    }
  | { phase: "reverse-prepare" }
  | {
      phase: "reverse-grab" | "reverse-glide";
      flights: ReverseFlightItem[];
    };

export function DemoBoard() {
  const [cards, setCards] = useState<DemoCard[]>(INITIAL_DEMO_CARDS);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [autoDemo, setAutoDemo] = useState<AutoDemoState>({ phase: "idle" });
  const [highlightColumns, setHighlightColumns] = useState<
    Set<ApplicationStatus>
  >(new Set());
  const [siblingOffsets, setSiblingOffsets] = useState<Record<string, number>>(
    {}
  );

  const gridRef = useRef<HTMLDivElement | null>(null);
  const boardBoundsRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const pendingReverseFlipRef = useRef<PendingFlipSnapshot | null>(null);

  const restrictToBoardBounds: Modifier = ({ transform, draggingNodeRect }) => {
    const boardEl = boardBoundsRef.current;
    if (!boardEl || !draggingNodeRect) return transform;

    const bounds = boardEl.getBoundingClientRect();
    const pad = 8;
    const minX = bounds.left + pad - draggingNodeRect.left;
    const maxX = bounds.right - pad - draggingNodeRect.right;
    const minY = bounds.top + pad - draggingNodeRect.top;
    const maxY = bounds.bottom - pad - draggingNodeRect.bottom;

    return {
      ...transform,
      x: Math.min(Math.max(transform.x, minX), maxX),
      y: Math.min(Math.max(transform.y, minY), maxY),
    };
  };

  const clearDemoTimers = () => {
    for (const t of timersRef.current) {
      clearTimeout(t);
    }
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearDemoTimers();
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 4 },
    })
  );

  const grouped = useMemo(() => {
    const map: Record<ApplicationStatus, DemoCard[]> = {
      campus_drive: [],
      applied: [],
      assessment: [],
      interview: [],
      offer: [],
      rejected: [],
      needs_review: [],
    };
    for (const card of cards) {
      map[card.status].push(card);
    }
    return map;
  }, [cards]);

  const activeCard = useMemo(
    () => cards.find((c) => c.id === activeId) ?? null,
    [cards, activeId]
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;

    const toStatus = String(over.id) as ApplicationStatus;
    if (!DEMO_STATUSES.includes(toStatus)) return;

    const id = String(active.id);
    const current = cards.find((c) => c.id === id);
    if (!current || current.status === toStatus) return;

    setHasInteracted(true);
    setCards((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, status: toStatus, updatedText: "Updated just now" }
          : c
      )
    );
  };

  const launchChoreographedDemo = () => {
    const grid = gridRef.current;
    if (!grid) return;

    const sourceEl = grid.querySelector<HTMLElement>(
      '[data-demo-card="demo-founders"]'
    );
    const targetSlotEl = grid.querySelector<HTMLElement>(
      '[data-demo-drop-slot="interview"]'
    );
    if (!sourceEl || !targetSlotEl) return;

    const gridRect = grid.getBoundingClientRect();
    const srcRect = sourceEl.getBoundingClientRect();
    const dstRect = targetSlotEl.getBoundingClientRect();

    const startX = srcRect.left - gridRect.left;
    const startY = srcRect.top - gridRect.top;
    const endX = dstRect.left - gridRect.left;
    const endY = dstRect.top - gridRect.top;

    setHighlightColumns(new Set());
    setAutoDemo({
      phase: "enter",
      startX,
      startY,
      endX,
      endY,
      width: srcRect.width,
      height: srcRect.height,
    });

    const t0 = setTimeout(() => {
      setAutoDemo((prev) =>
        prev.phase === "enter" ? { ...prev, phase: "approach" } : prev
      );
    }, 30);

    const t1 = setTimeout(() => {
      setAutoDemo((prev) =>
        prev.phase === "approach" ? { ...prev, phase: "grab" } : prev
      );
    }, 480);

    const t2 = setTimeout(() => {
      setAutoDemo((prev) =>
        prev.phase === "grab" ? { ...prev, phase: "glide" } : prev
      );
    }, 700);

    const t3 = setTimeout(() => {
      setHighlightColumns(new Set(["interview"]));
    }, 1350);

    const t4 = setTimeout(() => {
      setHighlightColumns(new Set());
      setAutoDemo({ phase: "idle" });
      setHasInteracted(true);
      setCards((prev) =>
        prev.map((c) =>
          c.id === "demo-founders"
            ? {
                ...c,
                status: "interview",
                role: "Tech Scout",
                dateTime: "Tue 11 AM",
                updatedText: "Updated just now",
              }
            : c
        )
      );
    }, 1860);

    timersRef.current = [t0, t1, t2, t3, t4];
  };

  useIsomorphicLayoutEffect(() => {
    if (autoDemo.phase !== "reverse-prepare") return;

    const firstMap = pendingReverseFlipRef.current;
    pendingReverseFlipRef.current = null;
    const grid = gridRef.current;

    if (!firstMap || !grid) {
      setAutoDemo({ phase: "idle" });
      setHasInteracted(false);
      return;
    }

    const gridRect = grid.getBoundingClientRect();
    const flights: ReverseFlightItem[] = [];
    const siblingDy: Record<string, number> = {};
    const targetColumns = new Set<ApplicationStatus>();

    for (const initialCard of INITIAL_DEMO_CARDS) {
      const first = firstMap[initialCard.id];
      const el = grid.querySelector<HTMLElement>(
        `[data-demo-card="${initialCard.id}"]`
      );
      if (!first || !el) continue;

      const endRect = el.getBoundingClientRect();
      const endX = endRect.left - gridRect.left;
      const endY = endRect.top - gridRect.top;

      if (first.card.status !== initialCard.status) {
        flights.push({
          card: first.card,
          startX: first.x,
          startY: first.y,
          endX,
          endY,
          width: first.width,
        });
        targetColumns.add(initialCard.status);
      } else {
        const dy = first.y - endY;
        if (Math.abs(dy) > 1) {
          siblingDy[initialCard.id] = dy;
        }
      }
    }

    if (flights.length === 0) {
      setSiblingOffsets({});
      setAutoDemo({ phase: "idle" });
      setHasInteracted(false);
      return;
    }

    setSiblingOffsets(siblingDy);
    setHighlightColumns(new Set());
    setAutoDemo({ phase: "reverse-grab", flights });

    const t0 = setTimeout(() => {
      setAutoDemo((prev) =>
        prev.phase === "reverse-grab"
          ? { ...prev, phase: "reverse-glide" }
          : prev
      );
    }, 120);

    const t1 = setTimeout(() => {
      setHighlightColumns(targetColumns);
    }, 760);

    const t2 = setTimeout(() => {
      setHighlightColumns(new Set());
      setSiblingOffsets({});
      setAutoDemo({ phase: "idle" });
      setHasInteracted(false);
    }, 1320);

    timersRef.current = [t0, t1, t2];
  }, [autoDemo.phase]);

  const handleDemoButton = () => {
    if (autoDemo.phase !== "idle") return;
    clearDemoTimers();

    if (hasInteracted) {
      const grid = gridRef.current;
      if (!grid) {
        setCards(INITIAL_DEMO_CARDS);
        setHasInteracted(false);
        return;
      }

      const initialStatusById = new Map(
        INITIAL_DEMO_CARDS.map((c) => [c.id, c.status])
      );
      const anyMovedAcrossColumns = cards.some(
        (c) => c.status !== initialStatusById.get(c.id)
      );

      if (!anyMovedAcrossColumns) {
        setCards(INITIAL_DEMO_CARDS);
        setHasInteracted(false);
        return;
      }

      const gridRect = grid.getBoundingClientRect();
      const firstMap: PendingFlipSnapshot = {};
      for (const card of cards) {
        const el = grid.querySelector<HTMLElement>(
          `[data-demo-card="${card.id}"]`
        );
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        firstMap[card.id] = {
          x: rect.left - gridRect.left,
          y: rect.top - gridRect.top,
          width: rect.width,
          card,
        };
      }

      pendingReverseFlipRef.current = firstMap;
      setCards(INITIAL_DEMO_CARDS);
      setAutoDemo({ phase: "reverse-prepare" });
      return;
    }

    requestAnimationFrame(() => {
      launchChoreographedDemo();
    });
  };

  const foundersSourceCard =
    cards.find((c) => c.id === "demo-founders") ?? INITIAL_DEMO_CARDS[10];

  const isPlaying = autoDemo.phase !== "idle";
  const isResetting =
    autoDemo.phase === "reverse-prepare" ||
    autoDemo.phase === "reverse-grab" ||
    autoDemo.phase === "reverse-glide";
  const isForwardDemo =
    autoDemo.phase === "enter" ||
    autoDemo.phase === "approach" ||
    autoDemo.phase === "grab" ||
    autoDemo.phase === "glide";
  const isForwardLifted =
    autoDemo.phase === "grab" || autoDemo.phase === "glide";
  const isForwardGliding = autoDemo.phase === "glide";
  const isReverseLifted =
    autoDemo.phase === "reverse-grab" || autoDemo.phase === "reverse-glide";
  const isReverseGliding = autoDemo.phase === "reverse-glide";

  const ghostCardIds = useMemo(() => {
    const ids = new Set<string>();
    if (autoDemo.phase === "grab" || autoDemo.phase === "glide") {
      ids.add("demo-founders");
    } else if (
      autoDemo.phase === "reverse-grab" ||
      autoDemo.phase === "reverse-glide"
    ) {
      for (const item of autoDemo.flights) {
        ids.add(item.card.id);
      }
    }
    return ids;
  }, [autoDemo]);

  const forwardDeltaX =
    autoDemo.phase === "glide" ? autoDemo.endX - autoDemo.startX : 0;
  const forwardDeltaY =
    autoDemo.phase === "glide" ? autoDemo.endY - autoDemo.startY : 0;

  return (
    <section
      id="preview"
      className="w-full bg-[#FDFBF7] px-5 pt-12 pb-8 sm:px-10 md:pt-14 md:pb-10"
    >
      <div className="mx-auto max-w-[1320px]">
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0">
            <div className="mb-1 flex items-center gap-2">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#F59E0B]" />
              <span className="font-mono text-xs font-bold tracking-wider text-amber-900 uppercase">
                Active Pipeline
              </span>
            </div>
            <h2 className="mobile-demo-heading font-bold tracking-tight text-[#111827] max-md:whitespace-nowrap md:text-3xl">
              Every application, in the right column.
            </h2>
            <p className="mt-2 inline-block max-w-full rounded-lg border border-[#EFECE3] bg-[#F8F5EE] px-2.5 py-1 text-xs font-medium text-[#4B5563] max-md:text-balance">
              Drag cards to see how it works, or watch the live demo.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDemoButton}
            disabled={isPlaying}
            className={cn(
              "hidden h-9 items-center gap-2 self-start rounded-full border px-4 text-xs font-medium shadow-2xs transition sm:self-auto md:inline-flex",
              isPlaying
                ? "border-blue-200 bg-blue-50 text-[#1D4ED8]"
                : "border-[#EFECE3] bg-white text-[#374151] hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
            )}
          >
            {isPlaying ? (
              <>
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#1D4ED8]" />
                <span>{isResetting ? "Resetting..." : "Playing demo..."}</span>
              </>
            ) : hasInteracted ? (
              <>
                <RotateCcw className="h-3.5 w-3.5 text-[#1D4ED8]" />
                <span>Reset demo</span>
              </>
            ) : (
              <>
                <MousePointerClick className="h-3.5 w-3.5 text-[#1D4ED8]" />
                <span>Try the demo</span>
              </>
            )}
          </button>
        </div>

        <DndContext
          id="demo-board-dnd"
          sensors={sensors}
          collisionDetection={closestCorners}
          modifiers={[restrictToBoardBounds]}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div
            ref={boardBoundsRef}
            className="min-h-[548px] w-full rounded-3xl border border-[#EFECE3] bg-[#FAF7F0]/60 p-2.5"
          >
            <div className="w-full overflow-x-auto p-1 xl:overflow-visible">
              <div
                ref={gridRef}
                className="relative grid min-h-[520px] min-w-[1040px] grid-cols-6 gap-3.5 max-md:min-w-[1230px]"
              >
              {DEMO_STATUSES.map((status) => (
                <DroppableDemoColumn
                  key={status}
                  status={status}
                  cards={grouped[status]}
                  ghostCardIds={ghostCardIds}
                  forceHighlight={highlightColumns.has(status)}
                  siblingOffsets={siblingOffsets}
                  isFlipGliding={isReverseGliding}
                />
              ))}

              {/* Forward choreographed live-cursor + floating Founders Fund card */}
              {isForwardDemo && (
                <>
                  {/* Lifted floating card clone */}
                  <div
                    aria-hidden="true"
                    style={{
                      left: autoDemo.startX,
                      top: autoDemo.startY,
                      width: autoDemo.width,
                      transform: `translate3d(${forwardDeltaX}px, ${forwardDeltaY}px, 0) ${
                        isForwardLifted
                          ? "rotate(2deg) scale(1.03)"
                          : "scale(1)"
                      }`,
                      transition: isForwardGliding
                        ? "transform 1100ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease"
                        : "transform 220ms ease-out, opacity 200ms ease",
                    }}
                    className={cn(
                      "pointer-events-none absolute z-30 flex flex-col gap-2.5 rounded-2xl border-2 bg-white p-3.5 shadow-[0_22px_45px_-12px_rgba(17,24,39,0.28)] ring-2 ring-[#1D4ED8]/25 max-md:p-3",
                      isForwardLifted ? "opacity-100" : "opacity-0",
                      highlightColumns.size > 0
                        ? "border-amber-300"
                        : "border-amber-300/80"
                    )}
                  >
                    <CardBody card={foundersSourceCard} />
                  </div>

                  {/* Animated live cursor */}
                  <div
                    aria-hidden="true"
                    style={{
                      left: autoDemo.startX + autoDemo.width * 0.62,
                      top: autoDemo.startY + 42,
                      transform:
                        autoDemo.phase === "enter"
                          ? "translate3d(56px, 44px, 0)"
                          : autoDemo.phase === "approach"
                            ? "translate3d(0px, 0px, 0)"
                            : `translate3d(${forwardDeltaX}px, ${forwardDeltaY}px, 0)`,
                      transition: isForwardGliding
                        ? "transform 1100ms cubic-bezier(0.22, 1, 0.36, 1)"
                        : "transform 400ms cubic-bezier(0.22, 1, 0.36, 1)",
                    }}
                    className="pointer-events-none absolute z-40 flex items-center justify-center"
                  >
                    <div
                      className={cn(
                        "flex h-9 w-9 items-center justify-center rounded-full border border-white bg-[#111827] text-white shadow-xl transition-transform duration-200",
                        isForwardLifted ? "scale-90" : "scale-100"
                      )}
                    >
                      <Hand className="h-4 w-4" />
                    </div>
                  </div>
                </>
              )}

              {/* Reverse reset flight clones (all moved cards fly back simultaneously without cursor) */}
              {isReverseLifted &&
                autoDemo.flights.map((item, idx) => {
                  const dx = isReverseGliding ? item.endX - item.startX : 0;
                  const dy = isReverseGliding ? item.endY - item.startY : 0;
                  const tiltDeg = item.endX >= item.startX ? 2 : -2;
                  const delayMs = Math.min(idx, 4) * 35;

                  return (
                    <div
                      key={item.card.id}
                      aria-hidden="true"
                      style={{
                        left: item.startX,
                        top: item.startY,
                        width: item.width,
                        transform: isReverseGliding
                          ? `translate3d(${dx}px, ${dy}px, 0) scale(1)`
                          : `translate3d(0px, 0px, 0) rotate(${tiltDeg}deg) scale(1.03)`,
                        transition: isReverseGliding
                          ? `transform 1050ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms, opacity 200ms ease`
                          : "transform 160ms ease-out, opacity 200ms ease",
                      }}
                      className={cn(
                        "pointer-events-none absolute z-30 flex flex-col gap-2.5 rounded-2xl border-2 bg-white p-3.5 shadow-[0_22px_45px_-12px_rgba(17,24,39,0.28)] ring-2 ring-[#1D4ED8]/20 max-md:p-3",
                        COLUMN_STYLES[item.card.status].cardBorder
                      )}
                    >
                      <CardBody card={item.card} />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <DragOverlay>
            {activeCard ? <DraggableDemoCard card={activeCard} isOverlay /> : null}
          </DragOverlay>
        </DndContext>
      </div>
    </section>
  );
}
