import Link from 'next/link';
import { LegalPage, List } from '@/components/pa/LegalPage';
import { SITE } from '@/lib/pinene';

export const metadata = {
  title: 'Privacy policy',
  description: 'What personal data Pinene Academy collects, why, who it is shared with, how long it is kept, and how to see, correct or delete it.',
};

const mail = <a href={`mailto:${SITE.email}`} className="underline">{SITE.email}</a>;

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      updated="16 December 2026"
      intro={
        <>
          <p>
            This policy explains what personal data Pinene Academy (registered as Pinine Academy, “we”) collects when you
            use this website, buy our books or take our online tests, and what we do with it. We follow India&apos;s Digital
            Personal Data Protection Act, 2023 and the rules made under it.
          </p>
          <p>
            Many of our students are under 18. If you are, a parent or guardian must read this policy and agree to it with you.
          </p>
        </>
      }
      sections={[
        {
          id: 'what-we-collect',
          title: 'What we collect',
          body: (
            <List
              items={[
                <><strong>Your account:</strong> name, email address, WhatsApp number, class, the exam you are preparing for, and a password (stored only in scrambled form, never readable by us). If you sign in with Google, we receive your name, email address and a Google account ID, not your Google password.</>,
                <><strong>Orders:</strong> the books you order, the delivery address, PIN code and phone number, and the order’s status and courier details.</>,
                <><strong>Tests:</strong> your answers, time taken, scores and ranks, and how many times you left the test tab during a live test.</>,
                <><strong>Messages:</strong> what you send through the contact form, by email or on WhatsApp.</>,
                <><strong>Consent:</strong> the date you (and, if you are under 18, your parent or guardian) agreed to this policy.</>,
                <><strong>Technical data:</strong> our servers keep short logs of requests (such as IP address and browser type) to keep the site secure and fix errors.</>,
              ]}
            />
          ),
        },
        {
          id: 'why',
          title: 'Why we use it',
          body: (
            <>
              <List
                items={[
                  'To create and run your account and sign you in securely.',
                  'To deliver and track your orders, and to contact you on WhatsApp or by phone about payment and delivery.',
                  'To run tests, grade them, show your results and analysis, and publish rank lists.',
                  'To keep tests fair: leaving the test tab is counted only to spot cheating in live tests.',
                  'To send you notices you ask for, such as test reminders, results and new books.',
                  'To answer your questions and complaints.',
                  'To keep the site secure and meet our legal duties, for example keeping invoices for tax.',
                ]}
              />
              <p>
                We do not sell your data. We do not show advertising, use advertising or analytics trackers, or build profiles of
                students for marketing.
              </p>
            </>
          ),
        },
        {
          id: 'toppers',
          title: 'Toppers and rank lists',
          body: (
            <p>
              When a student is among the top three in a weekly test, we may show their first name, last name and photo on our{' '}
              <Link href="/toppers" className="underline">toppers page</Link> and social media. We do this only after the student
              and, for anyone under 18, a parent or guardian agree. Write to us at any time and we will take it down.
            </p>
          ),
        },
        {
          id: 'sharing',
          title: 'Who we share it with',
          body: (
            <>
              <p>There is no online payment on this site, so we never collect card or bank details. We share only what each service needs to do its job for us:</p>
              <List
                items={[
                  <><strong>Google:</strong> Google sign-in, and Gmail, which sends our emails (sign-in codes, order updates and notices).</>,
                  <><strong>Cloudinary:</strong> stores photos shown on the site, such as toppers’ photos.</>,
                  <><strong>WhatsApp (Meta):</strong> when you send your order or a question to us on WhatsApp.</>,
                  <><strong>Couriers:</strong> your name, address, PIN code and phone number, to deliver your books.</>,
                  <><strong>Hostinger:</strong> hosts our website and database, and stores their backups.</>,
                ]}
              />
              <p>
                Some of these companies may store data outside India. We may also share data when the law requires it, for
                example with the police or a court.
              </p>
            </>
          ),
        },
        {
          id: 'storage',
          title: 'Cookies and your browser',
          body: (
            <>
              <p>We use one cookie, and only to keep you signed in. It is not used for tracking or advertising.</p>
              <p>
                Your browser also keeps your cart and, during a test, your answers until they reach our server, so you lose
                nothing if the connection drops. These stay on your device and are removed after the test is submitted.
              </p>
            </>
          ),
        },
        {
          id: 'retention',
          title: 'How long we keep it',
          body: (
            <List
              items={[
                'Your account, test results and preferences: while your account is open. If you do not sign in for 3 years, we delete the account.',
                'Orders and invoices: 8 years, as Indian tax law requires.',
                'Contact messages: 2 years.',
                'Server logs: up to 90 days. Backups: up to 30 days.',
              ]}
            />
          ),
        },
        {
          id: 'rights',
          title: 'Your rights',
          body: (
            <>
              <p>You, or your parent or guardian if you are under 18, can ask us to:</p>
              <List
                items={[
                  'tell you what personal data we hold about you and who we shared it with;',
                  'correct or complete it (you can change most details yourself under Profile);',
                  'delete your account and data, unless the law requires us to keep part of it, such as invoices;',
                  'stop using your data for anything you agreed to, by withdrawing your consent; and',
                  'name someone to act for you if you die or cannot act yourself.',
                ]}
              />
              <p>Email {mail} from the address on your account. We reply within 30 days.</p>
            </>
          ),
        },
        {
          id: 'security',
          title: 'Security',
          body: (
            <p>
              The site uses HTTPS. Passwords are stored scrambled, sign-in codes expire quickly, and only a few authorised staff can
              open the admin area, where every change is recorded. If a breach puts your data at risk, we will tell you and the Data
              Protection Board of India as the law requires.
            </p>
          ),
        },
        {
          id: 'grievance',
          title: 'Complaints',
          body: (
            <>
              <p>Our grievance officer handles privacy questions and complaints:</p>
              <p className="rounded-2xl bg-teal-soft px-4 py-3">
                Grievance Officer, Pinine Academy
                <br />
                {SITE.offices[1].address}
                <br />
                Email: {mail} · Phone: {SITE.phone}
              </p>
              <p>
                We reply within 30 days. If you are not satisfied, you can complain to the Data Protection Board of India.
              </p>
            </>
          ),
        },
        {
          id: 'changes',
          title: 'Changes to this policy',
          body: (
            <p>
              If we change this policy, we will update the date at the top. If a change affects how we use data you have already
              given us, we will email you and, where needed, ask for your consent again.
            </p>
          ),
        },
      ]}
    />
  );
}
