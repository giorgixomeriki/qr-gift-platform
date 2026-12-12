import "@/components/emotions/star.css";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { DemoRibbon } from "@/components/site/demo-ribbon";

/** The World of Emotions: the public site's header and footer around a full-bleed page (no max-width main). */
export default function EmotionsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="site-skin sx-page flex min-h-dvh flex-col">
      <DemoRibbon />
      <SiteHeader tone="night" />
      <main id="main" tabIndex={-1} className="w-full flex-1 outline-none">
        {children}
      </main>
      <SiteFooter tone="night" />
    </div>
  );
}
