import Link from "next/link";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="studio-gradient flex min-h-dvh flex-col items-center justify-center gap-6 p-8 text-center text-studio-foreground">
      <BrandLogo tone="light" />
      <div>
        <h1 className="font-heading text-3xl font-semibold">Page not found</h1>
        <p className="mt-2 text-sm text-studio-muted">The vehicle or page you are looking for is not in the catalog.</p>
      </div>
      <Button render={<Link href="/" />}>Browse vehicles</Button>
    </main>
  );
}
