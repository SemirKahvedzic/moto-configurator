"use client";

import { useState } from "react";
import { CheckCircle2, Copy, Download, Info } from "lucide-react";
import { toast } from "sonner";
import type { InquiryResult } from "@/types/inquiry";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { inquiryCustomerSchema, type InquiryCustomerInput } from "@/lib/configurator/validation";
import { formatCurrency } from "@/lib/configurator/pricing";
import { buildShareUrl, SHARE_PARAM } from "@/lib/configurator/serialization";
import { buildInquiryPayload } from "@/lib/inquiries/InquiryService";
import { getInquiryService } from "@/lib/inquiries/httpInquiryService";
import { INQUIRY_COUNTRIES } from "@/lib/inquiries/countries";
import { useConfiguratorStore } from "@/store/configuratorStore";
import { cn } from "@/lib/utils";
import { useConfiguration, useSummary, useVehicle } from "./hooks";

const COUNTRIES = INQUIRY_COUNTRIES;

type FieldErrors = Partial<Record<keyof InquiryCustomerInput, string>>;

const EMPTY: InquiryCustomerInput = { fullName: "", email: "", phone: "", country: "", message: "" };

interface RequestConfigurationFormProps {
  onSubmitted?: (result: InquiryResult) => void;
}

export function RequestConfigurationForm({ onSubmitted }: RequestConfigurationFormProps) {
  const vehicle = useVehicle();
  const configuration = useConfiguration();
  const summary = useSummary();
  const open = useConfiguratorStore((s) => s.activeDialog === "request");
  const openDialog = useConfiguratorStore((s) => s.openDialog);
  const closeDialog = useConfiguratorStore((s) => s.closeDialog);

  const [values, setValues] = useState<InquiryCustomerInput>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<InquiryResult | null>(null);

  const update =
    (field: keyof InquiryCustomerInput) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      setValues((v) => ({ ...v, [field]: event.target.value }));
      setErrors((e) => ({ ...e, [field]: undefined }));
    };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = inquiryCustomerSchema.safeParse(values);
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof InquiryCustomerInput;
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }

    setIsSubmitting(true);
    try {
      const shareUrl = buildShareUrl(stripShareParam(window.location.href), configuration);
      const payload = buildInquiryPayload(vehicle, configuration, parsed.data, shareUrl);
      const outcome = await getInquiryService().submit(payload);
      setResult(outcome);
      onSubmitted?.(outcome);
    } finally {
      setIsSubmitting(false);
    }
  };

  const close = () => {
    closeDialog();
    if (result?.status === "sent" || result?.status === "demo-not-sent") {
      setValues(EMPTY);
      setResult(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(value) => (value ? openDialog("request") : close())}>
      <DialogContent
        data-testid="request-dialog"
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
      >
        {result?.status === "sent" ? (
          <ResultSent inquiryId={result.inquiryId} onClose={close} />
        ) : result?.status === "demo-not-sent" ? (
          <ResultDemo payloadJson={JSON.stringify(result.payload, null, 2)} reason={result.reason} onClose={close} />
        ) : (
          <form onSubmit={submit} noValidate data-testid="request-form" className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              <DialogHeader className="mb-4">
                <DialogTitle>Request information</DialogTitle>
                <DialogDescription>
                  Tell us how to reach you. Your configuration summary will be attached to the inquiry.
                </DialogDescription>
              </DialogHeader>

              {result?.status === "error" && (
                <p role="alert" className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {result.message}
                </p>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="fullName" label="Full name" error={errors.fullName}>
                  <Input
                    id="fullName"
                    name="fullName"
                    autoComplete="name"
                    value={values.fullName}
                    onChange={update("fullName")}
                    aria-invalid={Boolean(errors.fullName)}
                  />
                </Field>
                <Field id="email" label="Email" error={errors.email}>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={values.email}
                    onChange={update("email")}
                    aria-invalid={Boolean(errors.email)}
                  />
                </Field>
                <Field id="phone" label="Phone" error={errors.phone}>
                  <Input
                    id="phone"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="+387 61 123 456"
                    value={values.phone}
                    onChange={update("phone")}
                    aria-invalid={Boolean(errors.phone)}
                  />
                </Field>
                <Field id="country" label="Country" error={errors.country}>
                  <select
                    id="country"
                    name="country"
                    autoComplete="country"
                    value={values.country}
                    onChange={update("country")}
                    aria-invalid={Boolean(errors.country)}
                    className={cn(
                      "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive",
                      !values.country && "text-muted-foreground",
                    )}
                  >
                    <option value="">Select a country</option>
                    {COUNTRIES.map(([code, name]) => (
                      <option key={code} value={code}>
                        {name}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="sm:col-span-2">
                  <Field id="message" label="Message (optional)" error={errors.message}>
                    <Textarea
                      id="message"
                      name="message"
                      rows={3}
                      value={values.message}
                      onChange={update("message")}
                      placeholder="Questions, preferred delivery date, trade-in…"
                    />
                  </Field>
                </div>
              </div>

              <section className="mt-5 rounded-lg border bg-muted/40 p-4" aria-labelledby="inquiry-summary-title">
                <h3 id="inquiry-summary-title" className="text-sm font-semibold">
                  {summary.vehicleName}
                </h3>
                <ul className="mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                  {summary.categories.map((category) => (
                    <li key={category.categoryId} className="truncate">
                      <span className="text-brand">{category.index}</span> {category.name}:{" "}
                      {category.items.length > 0 ? category.items.map((i) => i.option.name).join(", ") : "—"}
                    </li>
                  ))}
                </ul>
                {vehicle.showPrices !== false && (
                  <p className="mt-3 flex items-baseline justify-between text-sm">
                    <span className="text-muted-foreground">Total{vehicle.isDemoData ? " (demo pricing)" : ""}</span>
                    <span className="font-heading font-semibold tabular-nums">
                      {formatCurrency(summary.total, summary.currency)}
                    </span>
                  </p>
                )}
              </section>
            </div>

            <DialogFooter className="m-0 shrink-0 rounded-none border-t">
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" data-testid="request-submit" disabled={isSubmitting}>
                {isSubmitting ? "Sending…" : "Send inquiry"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function stripShareParam(href: string): string {
  const url = new URL(href);
  url.searchParams.delete(SHARE_PARAM);
  return url.toString();
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && (
        <p id={`${id}-error`} data-testid={`error-${id}`} className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function ResultSent({ inquiryId, onClose }: { inquiryId: string; onClose: () => void }) {
  return (
    <div className="flex flex-col gap-4 p-6 text-center" data-testid="request-sent">
      <CheckCircle2 className="mx-auto size-10 text-emerald-600" aria-hidden="true" />
      <DialogTitle>Inquiry sent</DialogTitle>
      <DialogDescription>
        Thank you. Your reference is <span className="font-mono">{inquiryId}</span>. We will be in touch shortly.
      </DialogDescription>
      <Button onClick={onClose} className="mx-auto">
        Done
      </Button>
    </div>
  );
}

function ResultDemo({ payloadJson, reason, onClose }: { payloadJson: string; reason: string; onClose: () => void }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(payloadJson);
      toast.success("Inquiry JSON copied to clipboard");
    } catch {
      toast.error("Clipboard is not available");
    }
  };

  const download = () => {
    const blob = new Blob([payloadJson], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `moto-inquiry-${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex min-h-0 flex-col" data-testid="request-demo-result">
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Info className="size-4 text-brand" aria-hidden="true" />
            Demo mode — inquiry not sent
          </DialogTitle>
          <DialogDescription>
            {reason} Your details were validated and packaged, but nothing has been delivered. Copy or download the
            inquiry payload below for testing.
          </DialogDescription>
        </DialogHeader>
        <pre className="mt-4 max-h-64 overflow-auto rounded-lg border bg-muted/40 p-3 text-[11px] leading-relaxed">
          {payloadJson}
        </pre>
      </div>
      <DialogFooter className="m-0 shrink-0 rounded-none border-t">
        <Button type="button" variant="outline" onClick={copy} data-testid="inquiry-copy">
          <Copy data-icon="inline-start" aria-hidden="true" />
          Copy JSON
        </Button>
        <Button type="button" variant="outline" onClick={download} data-testid="inquiry-download">
          <Download data-icon="inline-start" aria-hidden="true" />
          Download
        </Button>
        <Button type="button" onClick={onClose}>
          Close
        </Button>
      </DialogFooter>
    </div>
  );
}
