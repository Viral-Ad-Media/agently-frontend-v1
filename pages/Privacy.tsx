
import React from 'react';

const Privacy: React.FC = () => {
  return (
    <div className="min-h-screen bg-white font-inter pt-32 pb-20">
      <div className="max-w-4xl mx-auto px-6">
        <div className="text-center mb-20">
          <h2 className="text-xs font-black text-indigo-600 uppercase tracking-[0.3em] mb-4">Legal</h2>
          <h1 className="text-5xl lg:text-7xl font-black text-slate-900 tracking-tight mb-8 leading-none">Privacy Policy.</h1>
          <p className="text-xl text-slate-500 font-medium leading-relaxed">
            Your privacy is important to us. It is Agently's policy to respect your privacy regarding any information we may collect from you across our website.
          </p>
        </div>

        <div className="prose prose-slate max-w-none prose-headings:font-black prose-headings:tracking-tight prose-p:text-slate-500 prose-p:font-medium prose-p:leading-relaxed">
          <section className="mb-12">
            <h2 className="text-3xl font-black text-slate-900 mb-6 tracking-tight">1. Information We Collect</h2>
            <p>We only ask for personal information when we truly need it to provide a service to you. We collect it by fair and lawful means, with your knowledge and consent. We also let you know why we’re collecting it and how it will be used.</p>
          </section>

          <section className="mb-12">
            <h2 className="text-3xl font-black text-slate-900 mb-6 tracking-tight">2. Use of Information</h2>
            <p>We use your personal information to provide and improve our services, to communicate with you, and to comply with legal obligations. We may also use your information to personalize your experience and to send you promotional communications.</p>
          </section>

          <section className="mb-12">
            <h2 className="text-3xl font-black text-slate-900 mb-6 tracking-tight">3. Data Retention</h2>
            <p>We only retain collected information for as long as necessary to provide you with your requested service. What data we store, we’ll protect within commercially acceptable means to prevent loss and theft, as well as unauthorized access, disclosure, copying, use or modification.</p>
          </section>

          <section className="mb-12">
            <h2 className="text-3xl font-black text-slate-900 mb-6 tracking-tight">4. Third-Party Sharing</h2>
            <p>
              We do not sell your personal information, and we do not share it publicly. To run Agently, we rely on a small number
              of trusted service providers that process data on our behalf, only to provide the service to you:
            </p>
            <ul className="mt-4 space-y-3">
              <li>
                <strong className="text-slate-900">Twilio</strong> &mdash; provides phone numbers and carries phone calls and text
                messages. Twilio handles caller phone numbers, call audio and message content as calls and messages are connected.
              </li>
              <li>
                <strong className="text-slate-900">OpenAI</strong> &mdash; provides the AI that powers your voice agents and chat
                assistants. Conversation audio and text, and the information your agent needs to answer (such as your business
                details and open appointment times), are sent to OpenAI to generate responses, transcripts and summaries. OpenAI
                does not use data sent through its API to train its models.
              </li>
              <li>
                <strong className="text-slate-900">Other service providers</strong> &mdash; that host our servers and database,
                generate agent voices, process payments, and deliver account emails.
              </li>
            </ul>
            <p className="mt-6">
              These providers may use your data only to perform services for us, and they are required to protect it. Data
              received from Google APIs is shared with them only where needed to provide a feature you have turned on, in line
              with sections 7 and 8. We may also disclose information when required by law, or to protect the rights and safety
              of our users and of Agently.
            </p>
            <p className="mt-6">
              If we start using another third-party service that processes your personal information, we will update this page
              to include it.
            </p>
          </section>

          <section className="mb-12">
            <h2 className="text-3xl font-black text-slate-900 mb-6 tracking-tight">5. Cookies</h2>
            <p>Our website uses cookies to enhance your experience. You can choose to disable cookies in your browser settings, but this may affect the functionality of our website.</p>
          </section>

          <section className="mb-12">
            <h2 className="text-3xl font-black text-slate-900 mb-6 tracking-tight">6. Your Rights</h2>
            <p>You have the right to access, correct, or delete your personal information. You can also object to the processing of your information and request that we restrict the processing of your information.</p>
          </section>

          <section className="mb-12">
            <h2 className="text-3xl font-black text-slate-900 mb-6 tracking-tight">7. Calendar Integrations</h2>
            <p>
              If you connect your Google Calendar or Calendly account in Settings &rarr; Integrations, Agently accesses that
              account solely to book and manage appointments during phone calls handled by your AI voice agents. Connecting is
              optional, and Agently never accesses a calendar you have not explicitly connected.
            </p>
            <p className="mt-6"><strong className="text-slate-900">What we access from Google, and why:</strong></p>
            <ul className="mt-4 space-y-3">
              <li>
                <strong className="text-slate-900">Free/busy information</strong> (<code>calendar.freebusy</code>) &mdash; to check which
                time slots are open before the agent offers them to a caller. We do not read the titles, attendees or details of
                your existing events for this purpose, only whether a time range is free or busy.
              </li>
              <li>
                <strong className="text-slate-900">Calendar events</strong> (<code>calendar.events</code>) &mdash; to create an event when a
                caller books, and to cancel it if the booking is cancelled. Agently only creates, updates or deletes events it
                created itself, or that are directly tied to a booking made through Agently. It does not modify your other events.
              </li>
              <li>
                <strong className="text-slate-900">Basic profile</strong> (<code>openid</code>, <code>email</code>, <code>profile</code>) &mdash; to
                show which Google account is connected, so you can confirm the right calendar is linked.
              </li>
              <li>
                <strong className="text-slate-900">Your list of calendars</strong> (<code>calendar.calendarlist.readonly</code>) &mdash; to
                show which calendars the account has, so you can choose which one the agent books into. This is the
                names of your calendars, not what is in them.
              </li>
            </ul>
            <p className="mt-6">
              <strong className="text-slate-900">From Calendly</strong>, we request only what booking requires: reading your user
              profile, event types and availability, creating and cancelling scheduled events, and subscribing to webhooks so we
              learn about changes made outside Agently.
            </p>
            <p className="mt-6">
              Agently's use of information received from Google APIs adheres to the{' '}
              <a
                className="text-indigo-600 underline"
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noreferrer"
              >
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements. We do not use calendar data for advertising, we do not sell it, and we do
              not allow humans to read it except where required for security, to comply with the law, or with your explicit consent.
            </p>
            <p className="mt-6">
              <strong className="text-slate-900">What we store.</strong> Your calendar credentials are encrypted at rest with
              AES-256-GCM and are bound to your organisation, so a stored credential cannot be read in another tenant's context. For
              each appointment booked through Agently we also store the booking details supplied by the caller &mdash; typically a
              name, email address and phone number &mdash; together with the appointment time, so the booking can be shown to you,
              reconciled with your calendar and cancelled if needed.
            </p>
            <p className="mt-6">
              <strong className="text-slate-900">Disconnecting.</strong> You can disconnect at any time in Settings &rarr;
              Integrations. Doing so revokes Agently's access at the provider and deletes the stored credentials. You can also revoke
              access directly at{' '}
              <a
                className="text-indigo-600 underline"
                href="https://myaccount.google.com/permissions"
                target="_blank"
                rel="noreferrer"
              >
                myaccount.google.com/permissions
              </a>{' '}
              for Google, or in your Calendly account settings.
            </p>
          </section>

          <section className="mb-12">
            <h2 className="text-3xl font-black text-slate-900 mb-6 tracking-tight">8. Gmail Integration (sending email)</h2>
            <p>
              If you connect a Gmail account in Settings &rarr; Integrations, Agently uses it only to{' '}
              <strong className="text-slate-900">send</strong> emails on your behalf from that address &mdash; for example a
              follow-up, a meeting invite, a booking confirmation or a link to a caller your AI voice agent spoke with. Connecting
              is optional.
            </p>
            <p className="mt-6"><strong className="text-slate-900">What we access from Google, and why:</strong></p>
            <ul className="mt-4 space-y-3">
              <li>
                <strong className="text-slate-900">Send email on your behalf</strong> (<code>gmail.send</code>) &mdash; to deliver
                emails that you send from Agently, or that an email automation you have switched on sends for you. This permission
                can only send mail. Agently cannot read, search, delete or change the messages in your mailbox, and it does not
                create drafts in Gmail; the email is written inside Agently and Gmail only delivers it.
              </li>
              <li>
                <strong className="text-slate-900">Basic profile</strong> (<code>openid</code>, <code>email</code>, <code>profile</code>) &mdash; to
                show which Gmail address is connected, so you know which address emails will come from.
              </li>
            </ul>
            <p className="mt-6">
              <strong className="text-slate-900">When emails are sent.</strong> Agently sends an email only when a member of your
              team sends it, or when you have switched on an automation for that kind of email (such as booking confirmations).
              Automations are off until you turn them on, and a daily sending limit applies to each workspace.
            </p>
            <p className="mt-6">
              <strong className="text-slate-900">What we store.</strong> Your Gmail credentials are encrypted at rest with
              AES-256-GCM and bound to your organisation, in the same way as calendar credentials. For each email sent we keep a
              short record &mdash; the recipient address, the subject line, the time, whether it was delivered and Gmail's message
              ID &mdash; so you can see what was sent and so the sending limit can be enforced. We do not keep a copy of messages
              already in your mailbox, because we never read them.
            </p>
            <p className="mt-6">
              Agently's use of information received from Google APIs adheres to the{' '}
              <a
                className="text-indigo-600 underline"
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noreferrer"
              >
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements. We do not use Gmail data for advertising, we do not sell it, we do not use
              it to train AI models, and we do not allow humans to read it except where required for security, to comply with the
              law, or with your explicit consent.
            </p>
            <p className="mt-6">
              <strong className="text-slate-900">Disconnecting.</strong> You can disconnect Gmail at any time in Settings &rarr;
              Integrations. Doing so revokes Agently's access at Google and deletes the stored credentials. You can also revoke
              access directly at{' '}
              <a
                className="text-indigo-600 underline"
                href="https://myaccount.google.com/permissions"
                target="_blank"
                rel="noreferrer"
              >
                myaccount.google.com/permissions
              </a>
              .
            </p>
          </section>

          <section className="mb-12">
            <h2 className="text-3xl font-black text-slate-900 mb-6 tracking-tight">9. How We Protect Sensitive Data</h2>
            <p>
              We treat the following as sensitive data: your account credentials, the access tokens for accounts you connect
              (Google Calendar, Gmail and Calendly), data received from Google APIs, and the personal details of callers and
              contacts (names, phone numbers, email addresses, call recordings and transcripts). We protect it with these measures:
            </p>
            <ul className="mt-4 space-y-3">
              <li>
                <strong className="text-slate-900">Encryption in transit.</strong> All traffic between your browser or device and
                Agently, and between Agently and Google, travels over HTTPS (TLS). Our API instructs browsers to refuse unencrypted
                connections (HTTP Strict Transport Security).
              </li>
              <li>
                <strong className="text-slate-900">Encryption at rest.</strong> OAuth access and refresh tokens for Google and
                Calendly are encrypted with AES-256-GCM before they are stored. Each token is cryptographically bound to your
                organisation and connection, so a copied token cannot be decrypted in another account. The encryption key is kept
                in AWS Secrets Manager, separate from the database, and every access to it is logged. Our database is hosted with a
                provider that encrypts all stored data at rest.
              </li>
              <li>
                <strong className="text-slate-900">Passwords.</strong> Account passwords are stored only as salted bcrypt hashes,
                never in readable form. Sign-in and verification-code requests are rate-limited to protect against guessing attacks.
              </li>
              <li>
                <strong className="text-slate-900">Access control.</strong> Every request to our API is authenticated, and the data
                returned is limited to your own organisation. Within an organisation, roles (Owner, Admin, Viewer) are enforced on
                our servers, not only in the app. Sessions expire automatically, can be signed out remotely, and the account owner
                can see which devices are signed in.
              </li>
              <li>
                <strong className="text-slate-900">Limited staff access.</strong> Only authorised Agently personnel who need it to
                run and support the service can reach production systems, and administrative access requires a password plus a
                time-based one-time code (two-step verification). Staff do not read data received from Google APIs except as
                described in sections 7 and 8.
              </li>
              <li>
                <strong className="text-slate-900">Data minimisation.</strong> We request only the Google permissions each feature
                needs. Calendar availability uses free/busy information, and Gmail access is send-only, so Agently cannot read your
                mailbox.
              </li>
              <li>
                <strong className="text-slate-900">Secure logging.</strong> Passwords, tokens, API keys and verification codes are
                automatically removed from our application logs.
              </li>
              <li>
                <strong className="text-slate-900">Revocation and deletion.</strong> When you disconnect an integration, we revoke
                Agently's access at the provider and permanently delete the stored tokens.
              </li>
              <li>
                <strong className="text-slate-900">Incident response.</strong> If a security incident affects your personal data, we
                will investigate it promptly and notify you and the relevant authorities as required by applicable law.
              </li>
            </ul>
            <p className="mt-6">
              No method of transmission or storage is completely secure, but we review and improve these safeguards on an ongoing
              basis. To report a security concern, please email us at the address below.
            </p>
          </section>

          <section className="mb-12">
            <h2 className="text-3xl font-black text-slate-900 mb-6 tracking-tight">10. Contact Us</h2>
            <p>If you have any questions about our Privacy Policy, please contact us at agentlycallsupport@gmail.com.</p>
          </section>
        </div>
      </div>
    </div>
  );
};

export default Privacy;
