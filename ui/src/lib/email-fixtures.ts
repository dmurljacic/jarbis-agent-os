import type { ProcessInboundEmailRequest } from "@/lib/types";

export const SAMPLE_INBOUND_EMAIL_REQUEST: ProcessInboundEmailRequest = {
  email: {
    id: "sample_email_follow_up",
    provider: "gmail",
    messageId: "sample_email_follow_up",
    sender: "contractor@example.com",
    subject: "Please confirm the HVAC follow-up by April 8 at 3pm",
    receivedAt: "2026-04-02T10:15:00.000Z",
    htmlBody: `
      <div>
        <p>Hi Dan,</p>
        <p>Please confirm the HVAC follow-up by <strong>April 8 at 3pm</strong>.</p>
        <p>The visit estimate is <strong>$185.00</strong>.</p>
        <p>Thanks,</p>
        <p>Local Contractor</p>
      </div>
    `,
    textBody: "",
  },
  approvals: {
    allowOutbound: false,
    allowCalendarWrites: false,
    allowDestructive: false,
  },
};
