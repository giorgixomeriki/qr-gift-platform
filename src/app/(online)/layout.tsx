import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { DemoRibbon } from "@/components/site/demo-ribbon";

/**
 * Direct online gifts (/gift, /gift/{token}): the public site's chrome — the
 * same header and footer as the information pages — around a product flow
 * that is not itself an information page (so not in SITE_PAGES / the footer).
 */
export default function OnlineGiftLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="site-skin flex min-h-dvh flex-col">
      <DemoRibbon />
      <SiteHeader tone="night" />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-page pb-20 pt-12 outline-none md:pt-16">
        {children}
      </main>
      <SiteFooter tone="night" />
    </div>
  );
}
