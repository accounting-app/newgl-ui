"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { Modal } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast/toast-context";
import { getEmailSettings, getEmailStatus, isEmailAddress, saveEmailSettings, sendEmail, splitAddresses, type EmailKind, type EmailSettings, type EmailStatus } from "@/lib/services/email-service";

export type SendEmailRequest = {
  kind: EmailKind;
  relatedId?: string;
  to?: string;
  subject: string;
  message: string;
  /** The document as a page (what Print shows); it goes under the message. */
  html?: string;
  /** Shown above the form, e.g. "Invoice 1001, $250.00". */
  summary?: string;
};

/** Send a document by email: recipients, subject, message, and the sender settings. Nothing is sent until Send is pressed. */
export function SendEmailDialog({ request, onClose, onSent }: { request: SendEmailRequest | null; onClose: () => void; onSent?: () => void }) {
  const { toast } = useToast();
  const [to, setTo] = useState("");
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<EmailStatus | null>(null);
  const [settings, setSettings] = useState<EmailSettings>({ fromName: "", replyTo: "", signature: "" });
  const [showSettings, setShowSettings] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!request) return;
    setTo(request.to ?? "");
    setCc("");
    setSubject(request.subject);
    setMessage(request.message);
    setError("");
    setShowSettings(false);
    void getEmailStatus().then(setStatus).catch(() => setStatus(null));
    void getEmailSettings().then(setSettings).catch(() => undefined);
  }, [request]);

  if (!request) return null;

  async function send() {
    if (!request) return;
    const recipients = splitAddresses(to);
    const copies = splitAddresses(cc);
    const bad = [...recipients, ...copies].find((a) => !isEmailAddress(a));
    if (recipients.length === 0) return setError("Enter at least one email address.");
    if (bad) return setError(`"${bad}" is not a valid email address.`);
    if (!subject.trim()) return setError("Enter a subject.");
    setBusy(true);
    setError("");
    try {
      await sendEmail({ kind: request.kind, relatedId: request.relatedId, to: recipients, cc: copies.length ? copies : undefined, subject: subject.trim(), message, html: request.html });
      toast({ variant: "success", title: `Email sent to ${recipients.join(", ")}` });
      onSent?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The email could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  async function saveSettings() {
    try {
      setSettings(await saveEmailSettings(settings));
      toast({ variant: "success", title: "Email settings saved" });
      setShowSettings(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the settings.");
    }
  }

  return (
    <Modal open onClose={onClose} title="Send by email" description={request.summary} size="md" onTop>
      <div className="space-y-4">
        {status && !status.configured ? (
          <p role="status" className="rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] p-3 text-sm text-[var(--color-text-primary)]">
            Email isn&apos;t set up on this server yet, so nothing can be delivered. You can still fill this in; Send will say so until the email service is connected.
          </p>
        ) : null}
        <InputField label="To" value={to} onChange={(event) => setTo(event.target.value)} placeholder="name@example.com (separate several with commas)" />
        <InputField label="Cc" value={cc} onChange={(event) => setCc(event.target.value)} />
        <InputField label="Subject" value={subject} onChange={(event) => setSubject(event.target.value)} />
        <Textarea label="Message" rows={6} value={message} onChange={(event) => setMessage(event.target.value)} />
        {request.html ? <p className="text-xs text-[var(--color-icon-secondary)]">The document is included below your message.</p> : null}

        <button type="button" onClick={() => setShowSettings((open) => !open)} className="text-sm font-medium text-[var(--color-link-action)] hover:underline">
          {showSettings ? "Hide email settings" : "Email settings"}
        </button>
        {showSettings ? (
          <div className="space-y-3 rounded border border-[var(--color-divider-tertiary)] p-3">
            <InputField label="Sender name" value={settings.fromName} onChange={(event) => setSettings({ ...settings, fromName: event.target.value })} hint={status?.fromAddress ? `Sent from ${status.fromAddress}` : undefined} />
            <InputField label="Reply-to address" value={settings.replyTo} onChange={(event) => setSettings({ ...settings, replyTo: event.target.value })} hint="Replies go here. Leave empty to use your own email." />
            <Textarea label="Signature" rows={3} value={settings.signature} onChange={(event) => setSettings({ ...settings, signature: event.target.value })} />
            <Button variant="secondary" size="sm" onClick={() => void saveSettings()}>Save settings</Button>
          </div>
        ) : null}

        {error ? <p role="alert" className="text-sm text-[var(--color-negative)]">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void send()} disabled={busy}>{busy ? "Sending..." : "Send"}</Button>
        </div>
      </div>
    </Modal>
  );
}
