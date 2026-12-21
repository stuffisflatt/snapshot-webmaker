import { useEffect, useState } from "react";
import { CalendarCheck, MessageCircle, Phone } from "lucide-react";
import { BOOKING } from "@/lib/clinic";
import { S } from "@/lib/booking-strings";
import { track } from "@/lib/lead";
import { openWrite } from "@/components/WriteSheet";

/**
 * Phones only: [Book] [Write] [Call] within thumb reach from the services section on. Write opens
 * the messenger sheet, Call dials the clinic. It steps aside at the contact section, which carries
 * the same actions.
 */
export function MobileActionBar({ onBook }: { onBook: () => void }) {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const services = document.getElementById("services");
    const contact = document.getElementById("contact");
    if (!services || !contact) return;
    // The bar arrives once the services section fills half the screen (the story and doctors carry
    // their own buttons) and leaves while the contact section is in view.
    let raf = 0;
    const check = () => {
      raf = 0;
      const h = window.innerHeight,
        c = contact.getBoundingClientRect();
      const reached = services.getBoundingClientRect().top < h * 0.5;
      const atContact = c.top < h && c.bottom > 0;
      setShown(reached && !atContact);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    check();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div className="mobile-bar" data-shown={shown} inert={!shown}>
      <button type="button" className="mobile-bar-book" onClick={onBook}>
        <CalendarCheck aria-hidden="true" />
        Ամրագրել այցը
      </button>
      {BOOKING.messengers.length > 0 && (
        <button
          type="button"
          className="mobile-bar-call"
          aria-label={S.bar_write}
          onClick={openWrite}
        >
          <MessageCircle aria-hidden="true" />
        </button>
      )}
      <a
        className="mobile-bar-call"
        href={BOOKING.phoneHref}
        aria-label={S.bar_call}
        onClick={() => track("call_now_click")}
      >
        <Phone aria-hidden="true" />
      </a>
    </div>
  );
}
