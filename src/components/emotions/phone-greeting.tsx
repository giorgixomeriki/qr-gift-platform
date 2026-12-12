"use client";

import { GreetingRenderer, type GreetingRenderContent } from "@/components/greeting/greeting-renderer";

/**
 * The landing showcase's phone screen: the production GreetingRenderer,
 * embedded (it fills the phone, not the viewport), in recipient mode with
 * sample content — the same beats a recipient taps through (envelope,
 * message, photo, video, voice, ending). Nothing is fetched from or written
 * to the server; media are static sample files that load only when their
 * beat arrives, and nothing plays until it is tapped. Loaded on demand.
 */
export default function PhoneGreeting({
  themeKey,
  content,
  chrome,
  ending,
}: {
  themeKey: string;
  content: GreetingRenderContent;
  chrome: React.ReactNode;
  ending: React.ReactNode;
}) {
  return <GreetingRenderer key={themeKey} themeKey={themeKey} content={content} mode="recipient" embedded chrome={chrome} referral={ending} premium />;
}
