import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CreateYourOwnLab } from "@/components/greeting/design-studio-lab";
import { motionSoundEnabled } from "@/lib/sound/flag";

/**
 * Create Your Own — interactive demo of the Design Studio without a QR card or
 * database (designs are kept in memory; an uploaded photo stays on the device).
 * `?preset=<id>` opens a curated design, `?view=recipient` plays it. 404 unless NEXT_PUBLIC_LAB=1.
 */
export const metadata: Metadata = { title: "Create Your Own — lab", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NEXT_PUBLIC_LAB !== "1") notFound();
  const sp = await searchParams;
  const preset = typeof sp.preset === "string" ? sp.preset : null;
  const view = sp.view === "recipient" ? "recipient" : "studio";
  return <CreateYourOwnLab preset={preset} view={view} motionSound={motionSoundEnabled()} />;
}
