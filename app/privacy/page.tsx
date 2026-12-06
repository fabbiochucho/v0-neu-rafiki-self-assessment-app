import Link from "next/link"
import { LegalPage } from "@/components/legal-page"
import { LEGAL_CONTACT_EMAIL, LEGAL_OWNER } from "@/lib/legal"
import { DPO_CLAUSE } from "@/lib/dpo"

export const metadata = {
  title: "Privacy policy | NeuRafiki",
  description: "What NeuRafiki collects, why, who processes it, and how to access or delete your data.",
}

const email = <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      intro={`NeuRafiki is a neurodiversity screening and check-in tool run by ${LEGAL_OWNER}. This policy explains, in plain language, what information we collect, why, who helps us process it, and the choices you have. It is designed to support applicable data-protection requirements; it doesn't claim certification under any particular law.`}
      sections={[
        {
          id: "collect",
          heading: "What we collect",
          body: (
            <ul>
              <li>
                <strong>Your account:</strong> name, email address and sign-in details.
              </li>
              <li>
                <strong>Profiles:</strong> the people you screen, which may include a child you are the parent or
                guardian of.
              </li>
              <li>
                <strong>Screening answers and results:</strong> your responses across areas such as autism, ADHD,
                dyslexia, dyspraxia, sensory processing and executive function, and the results worked out from them.
              </li>
              <li>
                <strong>Check-ins:</strong> the options you choose and any notes you add.
              </li>
              <li>
                <strong>Consents:</strong> what you agreed to, for whom, and when.
              </li>
              <li>
                <strong>Payments:</strong> your plan, payment status and reference numbers. Card and mobile-money
                details are handled by our payment provider and never reach us.
              </li>
              <li>
                <strong>Messages you send us</strong> through the contact form.
              </li>
            </ul>
          ),
        },
        {
          id: "children",
          heading: "Children",
          body: (
            <p>
              Some of what is stored is about children and is sensitive. We only collect a child&apos;s screening
              answers with the explicit consent of their parent or legal guardian, asked for immediately before the
              screening begins. That consent can be withdrawn at any time.
            </p>
          ),
        },
        {
          id: "use",
          heading: "How we use it",
          body: (
            <ul>
              <li>To run screenings, work out results and show you reports.</li>
              <li>To save check-ins and send follow-up reminders you ask for.</li>
              <li>To take payments and manage your plan.</li>
              <li>To answer your messages, keep the service secure and fix problems.</li>
            </ul>
          ),
        },
        {
          id: "ai",
          heading: "The AI companion and Ask",
          body: (
            <>
              <p>
                The companion and the Ask page are optional, and the companion asks for your consent before first use. They
                receive the message you type and, during a screening, the wording of the current question and its answer
                options. On the results page the companion is also told each area&apos;s level (low, moderate or high) so it can
                explain it. They never receive your answers or percentage scores. They run on Cloudflare Workers AI, using Google&apos;s open Gemma model
                and the BGE-M3 model to find matching passages. Answers come from sources NeuRafiki has
                checked and approved, such as public health agency guidance and published research, and the sources are
                listed. Answers say when no clinician has reviewed a source yet. When there isn&apos;t an approved answer, the
                companion may give general information, clearly labelled as such. Neither gives a diagnosis.
              </p>
              <p>
                We don&apos;t save your conversations. If you choose to send a question to a NeuRafiki clinician, we save that
                one question, linked to your account, so the clinician can answer it. We delete it after 3 months, and you
                can delete it sooner on your Ask page. When it&apos;s answered we email you a link, not the question or the
                answer.
              </p>
              <p>
                You can also choose to ask questions in Telegram by linking a chat from your Account page. We then keep
                the Telegram chat number next to your account so we know who is asking, until you unlink it (send /stop
                to the bot, or use your Account page) or delete your account. Your questions and our answers pass
                through Telegram&apos;s servers, so don&apos;t include names or other identifying details. We never send
                screenings, answers or results to Telegram.
              </p>
              <p>
                Under an answer you can tell us whether it was clear and what you plan to do next. This is optional. We
                save your choices without your account, your question or the answer, so they can&apos;t be linked to you.
                If you add a comment, we delete it after 3 months.
              </p>
            </>
          ),
        },
        {
          id: "anda",
          heading: "Sharing with ANDA",
          body: (
            <p>
              ANDA, the African Neurodiversity Alliance, is our sister product for support plans, with its own
              account and billing. If you link the two, NeuRafiki sends ANDA a structured summary of a screening or
              check-in (for example the areas explored and options chosen), and only when you tick the sharing box for
              it. Raw screening answers and private notes are never shared. You can unlink at any time in your
              account. If you also use ÌMÒYE, the daily-learning app that runs on ANDA accounts, you can switch on a
              short summary from it on your Connections page (how many daily reports, attendance and learning
              targets) for learners whose ANDA record is yours. It is off until you switch it on, and you can
              switch it off again there. While it is on, NeuRafiki asks ANDA for it when you open that page and
              does not store it.
            </p>
          ),
        },
        {
          id: "organisations",
          heading: "Sharing with your school or clinic",
          body: (
            <p>
              An organisation can invite you by email, and you become a member only if you accept on your Account
              page; you can leave there at any time. If you belong to an organisation on NeuRafiki, it can&apos;t see
              your screenings. Where group reports are
              switched on for a school or clinic, you can choose, one screening at a time, to add a summary to its
              group totals: only the area and whether the indication was low, moderate or high. The organisation sees
              rounded totals, and only for an area that at least 10 people have shared. The totals are updated at
              most once a month, and only when the number of people sharing has changed by at least 5, so that no
              one can be picked out by comparing two reports. It never sees your name, your answers, your scores or
              whether you shared, and it has agreed not to require sharing or ask whether you did. You can stop sharing at any time in your
              account. Sharing also ends when you leave the organisation, and after 12 months.
            </p>
          ),
        },
        {
          id: "newsletter",
          heading: "Newsletter",
          body: (
            <p>
              If you choose to subscribe, we use your name and email address to send our newsletter about NeuRafiki
              and DiBadili Institute programmes and services, including new services we are developing and news and offers from our partners. Subscribing is
              a separate choice: the box is never ticked for you and you don&apos;t need it to use NeuRafiki. We send it
              only to adult account holders, never to children, and we keep a record of when you subscribed and the
              wording you agreed to. Every newsletter has an unsubscribe link, and you can also unsubscribe by emailing{" "}
              {email}; we stop as soon as you do. We send the newsletter ourselves: we never sell your details, and we never give them to a partner or anyone else for their own marketing unless you separately agree.
            </p>
          ),
        },
        {
          id: "processors",
          heading: "Who helps us process data",
          body: (
            <>
              <ul>
                <li>
                  <strong>Supabase:</strong> database and sign-in.
                </li>
                <li>
                  <strong>Vercel:</strong> hosting, plus Vercel Analytics for anonymous, aggregated page-visit counts.
                </li>
                <li>
                  <strong>Flutterwave:</strong> payments.
                </li>
                <li>
                  <strong>Cloudflare:</strong> the AI companion and Ask, only as described above, and the Turnstile
                  security check on sign-up and sign-in.
                </li>
                <li>
                  <strong>Sentry:</strong> error reports, so we can find and fix bugs.
                </li>
                <li>
                  <strong>Telegram:</strong> only if you link a Telegram chat, to carry the questions you send there and
                  our answers.
                </li>
                <li>
                  <strong>WhoGoHost (Go54):</strong> email hosting, for sending reminders and forwarding contact messages.
                </li>
              </ul>
              <p>We don&apos;t sell personal information, and we don&apos;t use it for advertising.</p>
            </>
          ),
        },
        {
          id: "legal-basis",
          heading: "Why we're allowed to use it",
          body: (
            <ul>
              <li>
                <strong>To provide the service you signed up for:</strong> your account, profiles, screenings, results and check-ins.
              </li>
              <li>
                <strong>Your consent:</strong> for information about a person&apos;s health, development or support
                needs, and for screenings, the AI companion and sharing with ANDA. You can withdraw it at any time.
              </li>
              <li>
                <strong>The law:</strong> keeping payment records.
              </li>
              <li>
                <strong>Keeping the service safe:</strong> preventing abuse and fixing problems.
              </li>
            </ul>
          ),
        },
        {
          id: "transfers",
          heading: "Where your data is processed",
          body: (
            <p>
              The providers listed above may store or process data outside your country, including in the United
              States and the European Union. We use providers whose data-processing terms commit them to protect it, and
              we only send each one what its job needs.
            </p>
          ),
        },
        {
          id: "cookies",
          heading: "Cookies and similar storage",
          body: (
            <>
              <p>We only use what the site needs to work:</p>
              <ul>
                <li>a sign-in cookie, so you stay signed in;</li>
                <li>Cloudflare Turnstile, a security check on the sign-up and sign-in forms that tells people from bots;</li>
                <li>your display choices, saved in your browser&apos;s local storage.</li>
              </ul>
              <p>
                On public holidays and celebration days the site shows a greeting and festive colours. If you are
                signed in, the day is chosen from the country on your first profile. To know that country&apos;s public
                holidays, our server asks a public holiday list (date.nager.at) for a year and a country. Nothing
                about you is sent, and your browser never contacts that service.
              </p>
              <p>
                Vercel Analytics counts page visits without cookies and without identifying you. We don&apos;t use
                advertising or cross-site tracking, and we don&apos;t allow other companies to track you across
                websites through our service. Because we don&apos;t track you across sites, we respond to a browser&apos;s
                &quot;Do Not Track&quot; signal in the same way as when there is no signal.
              </p>
            </>
          ),
        },
        {
          id: "security",
          heading: "Keeping it safe",
          body: (
            <p>
              Data is encrypted in transit. Screening answers and results are also encrypted in the database, and only
              our server can decrypt them. Results are worked out on the server so they can&apos;t be tampered with.
              Database rules limit every account to its own records. No system is perfectly secure, so please use a
              strong password and tell us straight away if you think your account has been misused.
            </p>
          ),
        },
        {
          id: "rights",
          heading: "Your choices and rights",
          body: (
            <ul>
              <li>
                See and update your information in your <Link href="/account">account</Link>.
              </li>
              <li>Withdraw consent for a profile, the companion or ANDA sharing at any time.</li>
              <li>
                Delete your account and all its data yourself, at any time, from your{" "}
                <Link href="/account">account page</Link>.
              </li>
              <li>
                Download a copy of your data from your <Link href="/account">account page</Link>, or ask for a copy or
                a correction by emailing {email}.
              </li>
              <li>
                If you&apos;re unhappy with how we handle your data, you can complain to the Nigeria Data Protection
                Commission (<a href="https://ndpc.gov.ng">ndpc.gov.ng</a>) or to the data-protection authority where you
                live. We&apos;d like the chance to put it right first, so please contact us too.
              </li>
            </ul>
          ),
        },
        {
          id: "retention",
          heading: "How long we keep it",
          body: (
            <p>
              We keep your information while your account is open. When you delete your account, we delete your
              profiles, screening answers and results, follow-ups, check-ins, consents and any link to ANDA.
              Withdrawing consent stops further use of that data for screening; delete your account if you also want
              it removed. Our payment provider keeps its own payment records for as long as the law requires.
            </p>
          ),
        },
        {
          id: "dpo",
          heading: DPO_CLAUSE.heading,
          body: (
            <>
              <p>{DPO_CLAUSE.intro}</p>
              <p>{DPO_CLAUSE.lead}</p>
              <ul>
                {DPO_CLAUSE.details.map(([label, value]) => (
                  <li key={label}>
                    {label}:{" "}
                    {label === "Official Contact Email" ? (
                      <a href={`mailto:${value}`}>{value}</a>
                    ) : label === "Contact Phone Number" ? (
                      <a href={`tel:${value}`}>{value}</a>
                    ) : (
                      value
                    )}
                  </li>
                ))}
              </ul>
              <p>{DPO_CLAUSE.closing}</p>
            </>
          ),
        },
        {
          id: "changes",
          heading: "Changes and contact",
          body: (
            <p>
              If we change this policy in a way that matters, we&apos;ll update the date above and tell you in the app
              or by email. Questions or requests: {email}. NeuRafiki is run by {LEGAL_OWNER}.
            </p>
          ),
        },
      ]}
    />
  )
}
