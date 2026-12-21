/**
 * Booking flow wording, Armenian first.
 *
 * DRAFT: every Armenian string here is a draft and must be checked by a native speaker before
 * launch. Polite form throughout (Դուք / Ձեր). The English comment on each line is the meaning to
 * keep. Strings marked PLACEHOLDER still need their final wording from the clinic.
 *
 * Placeholders filled at run time: {hours} opening hours, {phone} clinic phone, {app} messenger
 * name, {minutes} response time, {day} "today"/"tomorrow"/weekday, {time} opening time.
 */
export const BOOKING_STRINGS_REVIEWED = false;

export const S = {
  // Step 1: the form
  form_caption: "Ամրագրում", //                         "Booking"
  form_title: "Ամրագրել", //                            "Book" (title, first part)
  form_title_serif: "այցը", //                          "a visit" (title, serif part)
  pick_service: "Ընտրել ծառայություն", //               "Choose a service"
  pick_service_hint: "Վստահ չե՞ք՝ ընտրեք խորհրդատվություն․ բժիշկը կօգնի որոշել։", // "Not sure? Pick a consultation: the doctor will help you decide."
  name_label: "Անուն", //                               "Name"
  name_placeholder: "Անուն", //                         "Name"
  surname_label: "Ազգանուն", //                         "Surname"
  surname_placeholder: "Ազգանուն", //                   "Surname"
  phone_label: "Հեռախոս", //                            "Phone"
  submit: "Ուղարկել հայտը", //                          "Send my request"
  sending: "Ուղարկում ենք…", //                         "Sending…"
  consent_line: "Ուղարկելով՝ համաձայնում եք, որ կլինիկան կապվի Ձեզ հետ այս համարով։", // PLACEHOLDER "By sending, you agree the clinic may contact you on this number."
  error_name: "Գրեք Ձեր անունը", //                     "Please enter your name"
  error_phone: "Գրեք համարը՝ օրինակ +374 55 123456", //      "Enter the number, e.g. 55 123456" (after the +374 prefix)

  // Step 2: how to reach you
  choose_caption: "Հայտը պահված է", //                  "Request saved"
  choose_title: "Ինչպե՞ս կապվենք Ձեզ հետ", //           "How should we reach you?"
  btn_call: "Զանգահարեք ինձ", //                        "Call me"
  btn_write: "Գրեք ինձ", //                             "Write to me"
  choose_app: "Ընտրեք հավելվածը", //                    "Choose the app"
  saving: "Պահում ենք…", //                             "Saving…"

  // Step 3: confirmation
  received_title: "Ձեր հայտը ստացվեց", //               "We got your request"
  check_app_title: "Ստուգեք Ձեր {app}-ը", //              "Check your {app}"
  check_app_note:
    "Ձեր հայտն ընդունված է։ {app}-ում մեր մասնագետը կգրի Ձեզ {number} համարին՝ հաստատելու այցի օրն ու ժամը։ Եթե ուզում եք ինչ-որ բան փոխել, պարզապես պատասխանեք նրան։",
  //  "Your request is accepted. In {app} our staff will write to you at {number} to confirm the day and time of the visit. To change anything, just reply."
  error_day: "Ընտրեք օրը", //                              "Choose a day"
  summary_label: "Ձեր ընտրությունը", //                    "Your choice"
  time_label: "Ընտրեք մոտավոր ժամ", //                    "Pick an approximate time"
  time_hint: "Ճշգրիտ ժամը կհաստատենք Ձեզ հետ գրանցումից հետո։", // "We'll confirm the exact time with you after you book."
  soon_call: "Կզանգահարենք Ձեզ {minutes} րոպեի ընթացքում։", //            "We'll call you within 15 minutes."
  soon_message: "Կգրենք Ձեզ {app}-ով {minutes} րոպեի ընթացքում։", //       "We'll write to you on {app} within 15 minutes."
  later_call: "Կզանգահարենք Ձեզ {day}՝ ժամը {time}-ին։", //               "We'll call you tomorrow at {opening time}."
  later_message: "Կգրենք Ձեզ {app}-ով {day}՝ ոչ ուշ, քան ժամը {time}-ը։", // "We'll write to you on {app} at {opening time} at the latest."
  general_call: "Կզանգահարենք Ձեզ աշխատանքային ժամերին՝ {hours}։", //      "We'll call you during working hours: {hours}." (no exact time known)
  general_message: "Կգրենք Ձեզ {app}-ով աշխատանքային ժամերին՝ {hours}։", // "We'll write to you on {app} during working hours: {hours}."
  day_today: "այսօր", //                                "today"
  day_tomorrow: "վաղը", //                              "tomorrow"
  or_call_now: "Կամ զանգահարեք հենց հիմա՝ {phone}", //  "Or call us now: {phone}"
  or_write_first: "Կամ գրեք մեզ առաջինը", //            "Or write to us first"
  done: "Լավ", //                                       "OK" (closes the sheet)
  update_failed: "Ձեր ընտրությունը չհասավ մեզ, բայց հայտը պահված է․ կզանգահարենք Ձեզ։", // "Your choice didn't reach us, but the request is saved: we'll call you."

  // Fallback: the request could not be sent
  fallback_title: "Հաստատեք գրանցումը", //              "Confirm your booking" (the request could not be sent)
  choose_named:
    "Հարգելի {name}, ընտրեք Ձեզ հարմար տարբերակը՝ գրանցումը հաստատելու համար, և մենք կկապվենք Ձեզ հետ։", // "{name}, pick the way that suits you…"
  msg_perks:
    "Ստացեք գրանցման հաստատումն ու այցից առաջ հիշեցումները Viber-ով կամ WhatsApp-ով՝ արագ, ավտոմատ, 24/7։", // "Get the booking confirmation and reminders before the visit on Viber or WhatsApp: fast, automatic, 24/7."
  options_title: "Գրանցման հաստատման տարբերակներ", //   "Ways to confirm your booking"
  option_1: "Տարբերակ 1", //                              "Option 1"
  option_2: "Տարբերակ 2", //                              "Option 2"
  callback_title: "Ե՞րբ զանգահարենք Ձեզ", //              "When should we call you?"
  callback_note: "Կզանգենք մինչև Ձեր այցը՝ այն հաստատելու համար։ Ընտրեք Ձեզ հարմար ժամը։", // "We'll call before your visit to confirm it. Pick a time that suits you."
  callback_suggested: "Ձեզ հարմար ժամը զանգի համար", //   "A good time for you to take the call"
  callback_one:
    "Ձեր այցին քիչ ժամանակ է մնացել, ուստի կա միայն այս ժամը։ Կփորձենք կապվել Ձեզ հետ հնարավորինս շուտ։", // "Little time is left before your visit, so there is only this time. We'll try to reach you as soon as we can."
  callback_few:
    "Ձեր այցին քիչ ժամանակ է մնացել, ուստի հնարավոր է՝ չկարողանանք զանգել հենց ընտրած ժամին։ Կփորձենք կապվել հնարավորինս շուտ։", // "Little time is left before your visit, so we may not manage to call at exactly the chosen time. We'll try to reach you as soon as we can."
  callback_more: "Այլ ժամեր", //                          "Other times"
  callback_asap: "Հնարավորինս շուտ", //                   "As soon as possible"
  callback_confirm: "Հաստատել", //                        "Confirm"
  callback_done: "Կզանգահարենք Ձեզ {when}՝ {start}–{end} միջակայքում։", // "We'll call you {when} between {start} and {end}."
  done_call_title: "Կզանգահարենք Ձեզ", //                  "We'll call you"
  fallback_text:
    "Ընտրեք Ձեզ հարմար տարբերակը՝ գրանցումը հաստատելու համար, և մենք կկապվենք Ձեզ հետ։", // "Pick the way that suits you to confirm the booking, and we'll get in touch."
  retry: "Փորձել կրկին", //                             "Try again"
  confirm_call: "Զանգով հաստատում", //                   "Confirm by phone call"
  confirm_app: "{app} հաստատում", //                      "Confirm by {app}"
  edit_details: "Փոխել տվյալները", //                    "Change my details"
  send: "Ուղարկել", //                                   "Send"
  check_number: "Համոզվեք, որ սա Ձեր {app}-ի համարն է", // "Make sure this is your number on {app}"
  messenger_number: "{app}-ի համարը", //                  "Your {app} number" (label for screen readers)

  // Everywhere the 24/7 line appears (six places)
  line_247: "Գրեք մեզ ցանկացած ժամի՝ 24/7։ Զանգում ենք աշխատանքային ժամերին՝ {hours}", // "Write to us any time, 24/7. We call during working hours: {hours}."

  // Sticky bar and its Write sheet
  bar_call: "Զանգել", //                                "Call"
  bar_write: "Գրել", //                                 "Write"
  write_caption: "Հաղորդագրություն", //                 "Message"
  write_title: "Գրեք", //                               "Write" (title, first part)
  write_title_serif: "մեզ", //                          "to us" (title, serif part)

  // FAQ
  faq_night_q: "Կարո՞ղ եմ գրել գիշերը", //              PLACEHOLDER "Can I write at night?"

  back: "Հետ", //                                       "Back"
  call_confirmed: "Կզանգահարենք Ձեզ", //                  "We'll call you"
  called_soon: "Շուտով կզանգահարենք Ձեզ։", //            "We'll call you soon."
  called_later: "Հիմա աշխատանքային ժամ չէ․ կզանգահարենք {day}՝ ժամը {time}-ին։", // "It's outside working hours: we'll call you {day} at {time}."
  msg_fast: "Viber-ով կամ WhatsApp-ով՝ ավտոմատ, արագ և 24/7", // "By Viber or WhatsApp: automatic, fast and 24/7"
  book_now_247: "Գրանցվեք հիմա՝ գրեք մեզ, 24/7", //       "Book right now: write to us, 24/7"
  close: "Փակել", //                                    "Close"
} as const;

/** Weekday names, Sunday first: short for the hours line, full for "we'll call you on Monday". */
export const DAYS_SHORT = ["Կիր", "Երկ", "Երք", "Չրք", "Հնգ", "Ուրբ", "Շբթ"] as const; // DRAFT
export const DAYS_FULL = [
  "կիրակի",
  "երկուշաբթի",
  "երեքշաբթի",
  "չորեքշաբթի",
  "հինգշաբթի",
  "ուրբաթ",
  "շաբաթ",
] as const; // DRAFT

/** Fills {key} placeholders. */
export const fmt = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
