import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useSheet } from "@/components/useSheet";
import { CallNow, ChatButtons, line247 } from "@/components/BookingSheet";
import { S } from "@/lib/booking-strings";

/** The sticky bar's "Write" opens this sheet through this event. */
export const WRITE_EVENT = "clinic:write";
export const openWrite = () => window.dispatchEvent(new Event(WRITE_EVENT));

/** Write to the clinic: one tap opens the chat in Viber, WhatsApp or Telegram. */
export function WriteSheet() {
  const [open, setOpen] = useState(false);
  const { ref, closing, close, reopen } = useSheet(open, () => setOpen(false));

  useEffect(() => {
    const show = () => {
      setOpen(true);
      reopen();
    };
    window.addEventListener(WRITE_EVENT, show);
    return () => window.removeEventListener(WRITE_EVENT, show);
  }, [reopen]);

  if (!open) return null;
  return (
    <div
      className="bk bf"
      data-state={closing ? "closing" : "open"}
      role="dialog"
      aria-modal="true"
      aria-labelledby="write-title"
    >
      <button className="bk-scrim" aria-label={S.close} tabIndex={-1} onClick={() => close()} />
      <div ref={ref} className="bk-sheet bf-sheet" data-lenis-prevent>
        <span className="bk-grabber" aria-hidden="true" />
        <header className="bk-head">
          <div>
            <p className="bk-caption">{S.write_caption}</p>
            <h2 id="write-title" className="bk-title">
              {S.write_title} <span className="bk-serif">{S.write_title_serif}</span>
            </h2>
          </div>
          <button type="button" className="bk-close" aria-label={S.close} onClick={() => close()}>
            <X />
          </button>
        </header>
        <CallNow className="bf-phone" />
        <div className="bf-body">
          <ChatButtons />
          <p className="bf-247">{line247()}</p>
        </div>
      </div>
    </div>
  );
}
