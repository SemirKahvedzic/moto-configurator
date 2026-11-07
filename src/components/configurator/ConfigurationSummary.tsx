"use client";

import Image from "next/image";
import dynamic from "next/dynamic";
import { useState } from "react";
import { ArrowLeft, Bookmark, Box, Loader2, Pencil, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { formatCurrency, formatOptionPrice } from "@/lib/configurator/pricing";
import { useConfiguratorStore } from "@/store/configuratorStore";
import { useBackdrop, useRecapImages, useSummary, useVehicle } from "./hooks";

/** WebGL renderer, loaded only when the 3D view is opened in the summary (keeps three.js out of the dialog bundle). */
const VehicleModelViewer = dynamic(() => import("./VehicleModelViewer").then((m) => m.VehicleModelViewer), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center text-xs text-studio-foreground/80">
      <Loader2 className="mr-2 size-3.5 animate-spin" aria-hidden="true" />
      Loading 3D view…
    </div>
  ),
});

/** Full configuration review with per-category edit links. */
export function ConfigurationSummary() {
  const vehicle = useVehicle();
  const showPrices = vehicle.showPrices !== false;
  const summary = useSummary();
  const images = useRecapImages();
  const backdrop = useBackdrop();
  const open = useConfiguratorStore((s) => s.activeDialog === "summary");
  const openDialog = useConfiguratorStore((s) => s.openDialog);
  const closeDialog = useConfiguratorStore((s) => s.closeDialog);
  const requestScroll = useConfiguratorStore((s) => s.requestScrollToCategory);
  const selections = useConfiguratorStore((s) => s.configuration.selectedOptions);
  // The summary can show the configured car in 3D in place of its two images; "Back" returns to the images.
  // Every opening starts with the images.
  const [show3d, setShow3d] = useState(false);
  if (!open && show3d) setShow3d(false);

  const editCategory = (categoryId: string) => {
    closeDialog();
    requestScroll(categoryId);
  };

  return (
    <Dialog open={open} onOpenChange={(value) => (value ? openDialog("summary") : closeDialog())}>
      <DialogContent
        data-testid="summary-dialog"
        className="flex max-h-[92dvh] w-[calc(100%-1rem)] flex-col gap-0 overflow-y-auto overscroll-contain p-0 sm:max-w-3xl sm:overflow-hidden"
      >
        {/* Exterior and interior renders of the exact configuration, side by side. */}
        <div className="shrink-0 bg-studio" data-testid="summary-images">
          {show3d && vehicle.model3d ? (
            <div className="relative h-[min(52dvh,30rem)] text-studio-foreground" data-testid="summary-3d">
              <VehicleModelViewer
                vehicle={vehicle}
                selections={selections}
                cameraId={vehicle.cameras.find((camera) => camera.type === "exterior")?.id}
                applyInterior={false}
                backdrop={backdrop}
                className="h-full w-full"
              />
              <span className="pointer-events-none absolute bottom-2 left-3 text-[10px] font-medium tracking-[0.18em] uppercase opacity-80">
                {backdrop.scene ? "360° · drag to turn" : "360° · drag to rotate"}
              </span>
            </div>
          ) : (
            <div className={`grid gap-px bg-border ${images.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
              {images.map((image) => (
                <figure
                  key={image.camera.id}
                  // One image (no interior views): the whole width at the renders' own 16:9, a little lower on larger screens.
                  className={`relative m-0 bg-studio ${images.length > 1 ? "aspect-[4/3]" : "aspect-[16/9] sm:aspect-[2/1]"}`}
                >
                  {/* Showroom: its photograph behind the car layer, both cropped alike (cover) so the car stands on its floor. */}
                  {image.camera.type === "exterior" && backdrop.scene && (
                    <Image
                      src={backdrop.scene.image}
                      alt=""
                      aria-hidden="true"
                      fill
                      sizes="(min-width: 640px) 384px, 50vw"
                      className="object-cover"
                      data-testid="summary-backdrop-plate"
                      unoptimized
                    />
                  )}
                  <Image
                    src={image.src}
                    alt={image.alt}
                    fill
                    sizes={images.length > 1 ? "(min-width: 640px) 384px, 50vw" : "(min-width: 640px) 768px, 100vw"}
                    className="object-cover"
                    // The renders are pre-sized WebP files: shown as they are, in full quality, from the browser cache
                    // the stage already filled (the optimiser would scale them down and fetch them again).
                    unoptimized
                    data-testid={`summary-image-${image.camera.type}`}
                  />
                  <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
                  <figcaption className="absolute bottom-2 left-3 text-[10px] font-medium tracking-[0.18em] text-studio-foreground uppercase opacity-80">
                    {image.camera.name}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
          {/* The same 1 px line that separates the two images, between the images and the title. */}
          <div className="h-px bg-border" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3 px-5 py-3 text-studio-foreground">
            <div className="min-w-0">
              <p className="text-[11px] font-medium tracking-[0.18em] uppercase opacity-80">Your configuration</p>
              <DialogTitle className="font-heading text-xl font-semibold text-studio-foreground sm:text-2xl">
                {summary.vehicleName}
              </DialogTitle>
            </div>
            {vehicle.model3d && (
              <button
                type="button"
                onClick={() => setShow3d((value) => !value)}
                data-testid={show3d ? "summary-back" : "summary-view-3d"}
                className="flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-studio-border bg-white/5 px-3 text-xs font-medium text-studio-foreground transition-colors hover:border-brand hover:bg-brand hover:text-brand-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                {show3d ? (
                  <ArrowLeft className="size-3.5" aria-hidden="true" />
                ) : (
                  <Box className="size-3.5" aria-hidden="true" />
                )}
                {show3d ? "Back" : "View 3D"}
              </button>
            )}
          </div>
        </div>

        {/* Phones scroll the whole summary (images, options and the actions at the end) as one page for a larger
            view; from sm the options scroll between the fixed images and the action bar. */}
        <div className="shrink-0 px-5 py-5 sm:min-h-0 sm:flex-1 sm:shrink sm:overflow-y-auto">
          <DialogHeader className="mb-4">
            <DialogDescription>
              {vehicle.isDemoData && showPrices
                ? "All prices are illustrative demo values in EUR, not official manufacturer prices."
                : showPrices
                  ? "Review your selections before saving or requesting an offer."
                  : "Review your selections before saving or requesting a quote."}
            </DialogDescription>
          </DialogHeader>

          {showPrices && (
            <dl className="flex items-baseline justify-between text-sm">
              <dt className="font-medium">Base price</dt>
              <dd className="tabular-nums">{formatCurrency(summary.basePrice, summary.currency)}</dd>
            </dl>
          )}

          {summary.categories.map((category) => (
            <section key={category.categoryId} className="mt-5" aria-labelledby={`summary-${category.categoryId}`}>
              <div className="flex items-center justify-between gap-3">
                <h3 id={`summary-${category.categoryId}`} className="flex items-center gap-2 text-sm font-semibold">
                  <span className="text-[10px] tracking-[0.2em] text-brand">{category.index}</span>
                  {category.name}
                </h3>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => editCategory(category.categoryId)}
                  data-testid={`summary-edit-${category.categoryId}`}
                  aria-label={`Edit ${category.name}`}
                >
                  <Pencil data-icon="inline-start" aria-hidden="true" />
                  Edit
                </Button>
              </div>
              <ul className="mt-1.5 divide-y rounded-lg border">
                {category.items.length === 0 && (
                  <li className="px-3 py-2 text-xs text-muted-foreground">No options selected</li>
                )}
                {category.items.map((line) => (
                  <li key={line.option.id} className="flex items-baseline justify-between gap-3 px-3 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate">{line.option.name}</span>
                      <span className="block text-[11px] text-muted-foreground">{line.groupName}</span>
                    </span>
                    {showPrices && (
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {formatOptionPrice(line.option.price, summary.currency)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}

          {showPrices && (
            <>
              <Separator className="my-5" />
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Options</dt>
                  <dd className="tabular-nums">{formatCurrency(summary.optionsTotal, summary.currency)}</dd>
                </div>
                <div className="flex justify-between font-heading text-lg font-semibold">
                  <dt>Total</dt>
                  <dd className="tabular-nums" data-testid="summary-total">
                    {formatCurrency(summary.total, summary.currency)}
                  </dd>
                </div>
              </dl>
            </>
          )}
        </div>

        <DialogFooter className="m-0 shrink-0 rounded-none border-t sm:justify-between">
          <Button variant="outline" onClick={closeDialog} data-testid="summary-continue">
            Continue configuring
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => openDialog("save")}>
              <Bookmark data-icon="inline-start" aria-hidden="true" />
              Save
            </Button>
            <Button onClick={() => openDialog("request")}>
              <Send data-icon="inline-start" aria-hidden="true" />
              Request a quote
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
