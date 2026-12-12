import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { senderAccessEnabled } from "@/lib/greetings/sender-access";
import "@/components/sender/sender.css";

/** The sender's private pages (/my-gift): the public site's night chrome around a night-and-gold page. 404 while switched off. */
export default function SenderLayout({ children }: { children: React.ReactNode }) {
  if (!senderAccessEnabled()) notFound();
  return (
    <div className="site-skin flex min-h-dvh flex-col">
      <SiteHeader tone="night" />
      <main id="main" tabIndex={-1} className="sp-page px-page pb-20 pt-10 outline-none md:pt-14">
        {children}
      </main>
      <SiteFooter tone="night" />
    </div>
  );
}
