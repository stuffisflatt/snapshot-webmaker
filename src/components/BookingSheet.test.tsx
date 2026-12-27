import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { BookingSheet } from "./BookingSheet";

vi.mock("@/lib/lead", async (load) => ({
  ...(await load<typeof import("@/lib/lead")>()),
  track: vi.fn(),
  sendLead: vi.fn(),
  newLeadId: vi.fn(),
}));
vi.mock("@/lib/front-desk", async (load) => ({
  ...(await load<typeof import("@/lib/front-desk")>()),
  sendToFrontDesk: vi.fn(),
}));
import { track, sendLead, newLeadId } from "@/lib/lead";
import { sendToFrontDesk } from "@/lib/front-desk";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it.each(["call", "viber", "whatsapp"])("previews %s without tracking or submitting", (channel) => {
  const view = render(<BookingSheet open preset={{}} onClose={() => {}} />);
  const find = (selector: string) => document.querySelector<HTMLElement>(selector)!;
  // The first day the clinic is open (a closed day, such as Sunday, cannot be picked).
  fireEvent.click(find(".bk-day:not(:disabled)"));
  fireEvent.change(find("#bf-phone"), { target: { value: "00000000" } });
  fireEvent.click(find("button[type=submit]"));
  if (channel === "call") fireEvent.click(find(".bf-callbtn"));
  else {
    fireEvent.click(find(`.bf-msg[data-app="${channel}"]`));
    expect((find("#bf-msg-phone") as HTMLInputElement).value.replace(/\D/g, "")).toBe("00000000");
  }
  fireEvent.click(find(".bf-primary"));
  expect(find(".bf-reply[role=status]")?.textContent).toContain("Հայտ չի ուղարկվել");
  window.dispatchEvent(new Event("pagehide"));
  view.unmount();
  for (const fn of [track, newLeadId, sendLead, sendToFrontDesk]) expect(fn).not.toHaveBeenCalled();
});
