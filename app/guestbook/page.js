/** @format */

import SiteNav from "../component/SiteNav";
import SiteFooter from "../component/SiteFooter";
import GuestbookClient from "../component/GuestbookClient";

export const metadata = {
  title: "Guestbook",
  description: "Leave a note or signature in Timothy Okoduwa's guestbook.",
};

export default function GuestbookPage() {
  return (
    <div className="site-shell">
      <SiteNav />

      <main className="site-main">
        <GuestbookClient />
      </main>

      <SiteFooter />
    </div>
  );
}
