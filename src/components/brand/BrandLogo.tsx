import Image from "next/image";
import { SITE_NAME } from "@/lib/site";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  className?: string;
  /** Renders the "Configurator" label next to the mark. */
  withWordmark?: boolean;
  tone?: "light" | "dark";
}

/** Brand mark (placeholder until the client's logo arrives: replace public/brand/logo.svg). */
export function BrandLogo({ className, withWordmark = true, tone = "dark" }: BrandLogoProps) {
  const text = tone === "light" ? "text-studio-muted" : "text-muted-foreground";
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <Image src="/brand/logo.svg" alt={SITE_NAME} width={40} height={40} priority className="h-9 w-auto shrink-0" />
      {withWordmark && (
        <span className={cn("font-heading text-[15px] font-semibold tracking-[0.18em] uppercase", text)}>Configurator</span>
      )}
    </span>
  );
}
