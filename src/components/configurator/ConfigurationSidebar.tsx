"use client";

import { useEffect, useRef, useState } from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useConfiguratorStore } from "@/store/configuratorStore";
import { cn } from "@/lib/utils";
import { CategoryHeading, ConfigurationCategory } from "./ConfigurationCategory";
import { useVehicle } from "./hooks";

interface ConfigurationSidebarProps {
  /** `accordion` for the desktop panel, `tabs` for the mobile panel. */
  variant: "accordion" | "tabs";
  className?: string;
}

/** All configuration controls, generated from the vehicle's categories. */
export function ConfigurationSidebar({ variant, className }: ConfigurationSidebarProps) {
  const vehicle = useVehicle();
  const activeCategoryId = useConfiguratorStore((s) => s.activeCategoryId);
  const setActiveCategory = useConfiguratorStore((s) => s.setActiveCategory);
  const pendingScroll = useConfiguratorStore((s) => s.pendingScrollCategoryId);
  const requestScroll = useConfiguratorStore((s) => s.requestScrollToCategory);
  const containerRef = useRef<HTMLDivElement>(null);

  const [openItems, setOpenItems] = useState<string[]>(() => (activeCategoryId ? [activeCategoryId] : []));

  // "Edit" from the summary or the stepper: open the category and scroll it into view.
  useEffect(() => {
    if (!pendingScroll) return;
    const openTimer = window.setTimeout(() => {
      setActiveCategory(pendingScroll);
      setOpenItems([pendingScroll]);
    }, 0);
    const scrollTimer = window.setTimeout(() => {
      containerRef.current
        ?.querySelector<HTMLElement>(`[data-category-anchor="${pendingScroll}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      requestScroll(null);
    }, 120);
    return () => {
      window.clearTimeout(openTimer);
      window.clearTimeout(scrollTimer);
    };
  }, [pendingScroll, requestScroll, setActiveCategory]);

  // Another category became active outside the accordion (e.g. an interior image was chosen in the
  // viewer): open that panel instead of the others and bring it into view. Adjusting state during
  // render (not in an effect) keeps the open panels in step with the store without an extra pass.
  const [seenCategoryId, setSeenCategoryId] = useState(activeCategoryId);
  const [revealCategoryId, setRevealCategoryId] = useState<string | null>(null);
  if (activeCategoryId !== seenCategoryId) {
    setSeenCategoryId(activeCategoryId);
    if (variant === "accordion" && activeCategoryId && !openItems.includes(activeCategoryId)) {
      setOpenItems([activeCategoryId]);
      setRevealCategoryId(activeCategoryId);
    }
  }
  useEffect(() => {
    if (!revealCategoryId) return;
    const timer = window.setTimeout(() => {
      containerRef.current
        ?.querySelector<HTMLElement>(`[data-category-anchor="${revealCategoryId}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      setRevealCategoryId(null);
    }, 260); // after the 200 ms accordion collapse / expand, so the target's position is final
    return () => window.clearTimeout(timer);
  }, [revealCategoryId]);

  // Phones / tablets: the category tabs slide away under the pinned preview while the page scrolls and come
  // back as soon as scrolling stops, leaving more room for the options.
  const [scrolling, setScrolling] = useState(false);
  useEffect(() => {
    if (variant !== "tabs") return;
    let timer: number | undefined;
    const onScroll = () => {
      setScrolling(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setScrolling(false), 180);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(timer);
    };
  }, [variant]);

  if (variant === "tabs") {
    return (
      <div ref={containerRef} className={cn("flex flex-col", className)}>
        <Tabs value={activeCategoryId} onValueChange={(value) => setActiveCategory(String(value))} className="gap-0">
          <TabsList
            variant="line"
            aria-label="Configuration categories"
            data-scrolling={scrolling || undefined}
            className={cn(
              "scrollbar-none sticky top-(--viewer-h) z-20 h-auto w-full touch-pan-x group-data-horizontal/tabs:h-auto justify-start gap-1 overflow-x-auto overflow-y-hidden overscroll-x-contain border-b bg-background/95 px-2 pt-1.5 pb-0 backdrop-blur",
              "transition-[translate,opacity] duration-200 ease-out",
              scrolling && "pointer-events-none -translate-y-full opacity-0",
            )}
          >
            {vehicle.categories.map((category) => (
              <TabsTrigger
                key={category.id}
                value={category.id}
                data-testid={`tab-${category.id}`}
                className="h-10 shrink-0 gap-2 rounded-b-none px-3 pb-1.5 group-data-horizontal/tabs:after:bottom-0"
              >
                <span className="text-[10px] tracking-[0.2em] text-brand">{category.index}</span>
                {category.name}
              </TabsTrigger>
            ))}
          </TabsList>
          {vehicle.categories.map((category) => (
            <TabsContent
              key={category.id}
              value={category.id}
              className="px-4 pt-4 pb-6"
              data-category-anchor={category.id}
            >
              <ConfigurationCategory category={category} />
            </TabsContent>
          ))}
        </Tabs>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={cn("flex flex-col", className)}>
      <Accordion
        multiple
        value={openItems}
        onValueChange={(value) => {
          const next = (value as (string | number)[]).map(String);
          const latest = next.find((id) => !openItems.includes(id));
          // One panel at a time: opening a category collapses the others and brings it into view.
          setOpenItems(latest ? [latest] : next);
          if (latest) {
            setActiveCategory(latest);
            setRevealCategoryId(latest);
          }
        }}
        className="gap-2 px-4 py-4"
      >
        {vehicle.categories.map((category) => {
          const isOpen = openItems.includes(category.id);
          return (
            <AccordionItem
              key={category.id}
              value={category.id}
              data-category-anchor={category.id}
              className={cn(
                "scroll-mt-16 rounded-2xl border transition-colors not-last:border-b",
                isOpen ? "border-border bg-card shadow-sm" : "border-transparent bg-muted/40 hover:bg-muted/70",
              )}
            >
              <AccordionTrigger
                data-testid={`category-trigger-${category.id}`}
                className="rounded-2xl px-4 py-3.5 hover:no-underline"
              >
                <CategoryHeading category={category} active={category.id === activeCategoryId} />
              </AccordionTrigger>
              <AccordionContent className="px-4 pt-1 pb-5">
                <ConfigurationCategory category={category} />
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
    </div>
  );
}
