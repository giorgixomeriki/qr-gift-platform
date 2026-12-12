import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { OpenSenderLink } from "@/components/sender/open-link";
import { senderAccessEnabled } from "@/lib/greetings/sender-access";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("senderAccess");
  return { title: { absolute: t("metaTitle") }, robots: { index: false, follow: false } };
}

/** Where a private sender link lands (/my-gift#token). The server never sees the token in this request. */
export default function OpenSenderLinkPage() {
  if (!senderAccessEnabled()) notFound();
  return <OpenSenderLink />;
}
