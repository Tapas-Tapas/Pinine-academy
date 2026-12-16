import Link from 'next/link';
import { LegalPage, List } from '@/components/pa/LegalPage';
import { SITE, whatsappLink } from '@/lib/pinene';

export const metadata = {
  title: 'Terms of use',
  description: 'The rules for using Pinene Academy: accounts, online mock tests, book orders, delivery, returns, refunds and classroom coaching.',
};

const mail = <a href={`mailto:${SITE.email}`} className="underline">{SITE.email}</a>;
const wa = <a href={whatsappLink('Hi Pinene Academy, I need help with my order.')} target="_blank" rel="noreferrer" className="underline">WhatsApp</a>;

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of use"
      updated="16 December 2026"
      intro={
        <p>
          These terms apply when you use this website, create an account, take our online tests, order our books or join our
          classes. The site is run by Pinine Academy, {SITE.offices[1].address} (“Pinene Academy”, “we”).
          By using the site you agree to these terms and to our <Link href="/privacy" className="underline">privacy policy</Link>.
          If you are under 18, a parent or guardian must agree to them with you.
        </p>
      }
      sections={[
        {
          id: 'accounts',
          title: 'Your account',
          body: (
            <List
              items={[
                'Give your real name and details, and keep them up to date.',
                'One account per student. Do not share your account or password.',
                'You are responsible for what happens in your account. Tell us at once if you think someone else has used it.',
                'We may suspend an account that breaks these terms, for example for cheating in tests.',
              ]}
            />
          ),
        },
        {
          id: 'tests',
          title: 'Online tests',
          body: (
            <>
              <List
                items={[
                  'Live tests open and close at the times shown. Answers are submitted automatically when time runs out.',
                  'Write the test yourself, without help from others or from websites. Leaving the test tab is recorded, and we may cancel the results of anyone who cheats.',
                  'Scores, ranks and analysis are a guide to your preparation. They do not guarantee a result in JEE, NEET, board or any other exam.',
                  'We are not connected with NTA, CBSE or any exam board. “NTA-style” means our tests follow the same format.',
                  'If a technical fault on our side affects a test, we may re-run it or adjust the results.',
                ]}
              />
            </>
          ),
        },
        {
          id: 'content',
          title: 'Our books and content',
          body: (
            <p>
              Our books, questions, solutions, notes, test papers and the design of this site belong to Pinene Academy. You may use
              them for your own study. Do not copy, scan, share, sell or post them online, and do not use them to teach others for
              money, without our written permission.
            </p>
          ),
        },
        {
          id: 'orders',
          title: 'Orders and payment',
          body: (
            <List
              items={[
                'When you place an order, we call or message you to confirm the total, delivery and payment. An order is accepted only when we confirm it.',
                'Prices are in Indian rupees and include GST unless shown otherwise. We may change prices, but not for an order we have already confirmed.',
                'There is no online payment on this site. After we confirm your order on WhatsApp or by phone, we send you our payment details and you pay us directly. We never ask for your card number, CVV, OTP or UPI PIN.',
                'If a book is out of stock after you order, we tell you and refund anything you have paid for it.',
              ]}
            />
          ),
        },
        {
          id: 'shipping',
          title: 'Delivery',
          body: (
            <List
              items={[
                'We deliver across India. Orders ship within 24 hours of confirmation and usually arrive in 3–5 working days; remote areas can take longer.',
                `Delivery is free on orders above ₹${SITE.freeDeliveryAbove}. Below that, the delivery charge is shown before you confirm.`,
                <>You can follow your order and its courier details in your <Link href="/dashboard/orders" className="underline">dashboard</Link>.</>,
                'Check the address before you confirm. If a parcel comes back because the address was wrong or nobody accepted it, we may charge the cost of sending it again.',
              ]}
            />
          ),
        },
        {
          id: 'refunds',
          title: 'Cancellations, returns and refunds',
          body: (
            <>
              <List
                items={[
                  'You can cancel an order free of charge until it has shipped. We refund the full amount.',
                  <>If a book arrives damaged, misprinted or wrong, message us on {wa} or email {mail} within 7 days of delivery, with your order ID and a photo. We send a replacement free of charge, or a refund if we cannot replace it.</>,
                  'We check every book before it is sent. Books that arrive in good condition cannot be returned or exchanged.',
                  'Refunds go back to the way you paid, within 7 working days of being approved.',
                ]}
              />
            </>
          ),
        },
        {
          id: 'coaching',
          title: 'Classroom coaching',
          body: (
            <p>
              Batch timings, fees and what is included are given to you in writing when you join a batch. Coaching fees are not
              refundable once paid. If we cancel a batch ourselves, we refund the fees for the classes that were not held.
            </p>
          ),
        },
        {
          id: 'use',
          title: 'Using the site fairly',
          body: (
            <List
              items={[
                'Do not try to break into accounts, the admin area or our servers, or to get around limits on the site.',
                'Do not copy the site or its questions with bots or scripts.',
                'Do not post or send anything unlawful, abusive or misleading.',
              ]}
            />
          ),
        },
        {
          id: 'liability',
          title: 'Our responsibility',
          body: (
            <>
              <p>
                We work hard to keep the site running and our books and answers correct. Mistakes can still happen: if you find
                one, tell us and we will fix it. The site may sometimes be unavailable for maintenance or for reasons outside our
                control.
              </p>
              <p>
                As far as the law allows, our responsibility for any order is limited to the amount you paid for it. Nothing in
                these terms takes away your rights under the Consumer Protection Act, 2019.
              </p>
            </>
          ),
        },
        {
          id: 'law',
          title: 'Law and disputes',
          body: (
            <p>
              These terms are governed by Indian law. Please contact us first so we can try to sort out any problem. If we cannot,
              disputes will be heard by the courts in Khordha, Odisha.
            </p>
          ),
        },
        {
          id: 'contact',
          title: 'Changes and contact',
          body: (
            <p>
              We may update these terms; the date at the top shows when. Questions or complaints: email {mail}, call {SITE.phone}{' '}
              ({SITE.hours}) or message us on {wa}. Our grievance officer is named in the{' '}
              <Link href="/privacy#grievance" className="underline">privacy policy</Link>.
            </p>
          ),
        },
      ]}
    />
  );
}
