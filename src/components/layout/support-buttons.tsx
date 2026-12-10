"use client";

import type { ButtonHTMLAttributes } from "react";
import { HELP_URL, SUPPORT_EMAIL } from "@/configuration";

// Both buttons stay hidden (the page's data-hidden-until-wired rule) until the server has an address to send them to.
type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "disabled">;

/** Opens the person's email app with a message to support, noting which page they were on. */
export function FeedbackButton(props: Props) {
  const configured = Boolean(SUPPORT_EMAIL);
  return (
    <button
      {...props}
      type="button"
      data-hidden-until-wired={configured ? undefined : ""}
      onClick={() => {
        const subject = encodeURIComponent("Feedback");
        const body = encodeURIComponent(`\n\n---\nPage: ${window.location.pathname}`);
        window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
      }}
    />
  );
}

/** Opens the help page in a new tab. */
export function HelpButton(props: Props) {
  const configured = Boolean(HELP_URL);
  return (
    <button {...props} type="button" data-hidden-until-wired={configured ? undefined : ""} onClick={() => window.open(HELP_URL, "_blank", "noopener,noreferrer")} />
  );
}
