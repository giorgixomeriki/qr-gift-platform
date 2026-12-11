import type { Metadata } from "next";
import { notFound } from "next/navigation";
import en from "@/messages/en.json";
import ka from "@/messages/ka.json";
import { WorldsLab } from "./worlds-lab";

/** The eight curated worlds side by side with their sample copy, at rest or playing (`?play=1`). `?only=<id>&lang=ka|en` shows one (gallery renders). 404 unless NEXT_PUBLIC_LAB=1. */
export const metadata: Metadata = { title: "Theme worlds — lab", robots: { index: false, follow: false } };

const IDS = ["romantic", "luxury-vintage", "sakura-dream", "elegant", "wedding", "birthday", "celebration", "minimal", "create-your-own"] as const;

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NEXT_PUBLIC_LAB !== "1") notFound();
  const sp = await searchParams;
  const lang = sp.lang === "ka" ? "ka" : "en";
  const themes = (lang === "ka" ? ka : en).themes as Record<string, { opening: string; sample: string }>;
  const only = typeof sp.only === "string" ? sp.only : null;
  const worlds = IDS.filter((id) => !only || id === only).map((id) => ({ id, opening: themes[id]?.opening ?? "", message: themes[id]?.sample ?? "" }));
  return (
    <div lang={lang}>
      <WorldsLab worlds={worlds} play={sp.play === "1"} single={!!only} />
    </div>
  );
}
