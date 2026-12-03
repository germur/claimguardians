import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import LeadCaptureForm, { inputClass } from './LeadCaptureForm';
import { getTechnicalSource, sendAnalyticsEvent } from '../lib/analytics';
import { getPageContext } from '../lib/page-context';
import { insurerDocumentRequest } from '../lib/estimate-comparison';

const documentChoices = [
  ['payment', 'I have a payment or notice'],
  ['estimate', 'I have the insurer’s repair estimate'],
  ['unsure', 'I’m not sure what I have'],
] as const;
type DocumentChoice = typeof documentChoices[number][0];

export default function EstimateReview() {
  const [story, setStory] = useState('');
  const [documents, setDocuments] = useState<DocumentChoice | ''>('');
  const [reviewNotes, setReviewNotes] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState('');
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const message = useRef<HTMLTextAreaElement>(null);
  const readyForReview = documents === 'estimate';

  useEffect(() => {
    if (reviewNotes !== null) reviewHeading.current?.focus();
  }, [reviewNotes]);

  function openReview(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const documentLabel = documentChoices.find(([value]) => value === documents)?.[1];
    setReviewNotes([story.trim(), documentLabel ? `Documents on hand: ${documentLabel}.` : ''].filter(Boolean).join('\n\n'));
    sendAnalyticsEvent('estimate_review_opened', { ...getPageContext(), technical_source: getTechnicalSource() });
  }

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(insurerDocumentRequest);
      setCopyStatus('Message copied. Paste it into your insurer’s claim portal or email.');
      sendAnalyticsEvent('estimate_document_request_copied', { ...getPageContext(), technical_source: getTechnicalSource() });
    } catch {
      message.current?.focus();
      message.current?.select();
      setCopyStatus('Message selected. Use your device’s copy command.');
    }
  }

  return <div className="grid items-start gap-5 lg:grid-cols-[1.12fr_1fr]">
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      {reviewNotes === null ? <form method="dialog" onSubmit={openReview} className="space-y-5">
        <div>
          <h2 className="text-2xl font-bold text-[#082142]">Tell us what happened</h2>
          <p className="mt-2 text-slate-700">Start with the payment, what repairs are supposed to cost, or a decision you need to make soon.</p>
        </div>
        <label htmlFor="estimate-story" className="form-label">
          What are you trying to figure out? <span className="font-normal">(optional)</span>
          <textarea id="estimate-story" data-clarity-mask="True" rows={4} maxLength={1800} value={story} onChange={event => setStory(event.target.value)}
            aria-describedby="estimate-story-hint" className={inputClass}
            placeholder="The insurer sent a payment, but my contractor’s quote is higher. They’re asking if they can start Monday." />
        </label>
        <p id="estimate-story-hint" className="text-sm text-slate-600">Keep policy numbers, claim numbers and private documents for follow-up.</p>
        <fieldset className="space-y-2">
          <legend className="mb-2 font-bold text-[#082142]">What do you have in front of you?</legend>
          {documentChoices.map(([value, label]) => <label key={value} className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm text-slate-800">
            <input className="mt-1 size-4 accent-[#006775]" type="radio" name="estimate-documents" value={value}
              checked={documents === value} onChange={() => { setDocuments(value); setCopyStatus(''); }} />
            <span>{label}</span>
          </label>)}
        </fieldset>
        <button type="submit" className="btn-accent">Get help with my claim</button>
      </form> : <section aria-labelledby="estimate-review-heading">
        <h2 id="estimate-review-heading" ref={reviewHeading} tabIndex={-1} className="text-2xl font-bold text-[#082142]">Request a free claim review</h2>
        <p className="my-4 text-slate-700">Tell us how to reach you. Our team can discuss the difference, the records you have and what to ask your insurer next.</p>
        <LeadCaptureForm leadType="estimate_review" initialDescription={reviewNotes} />
      </section>}
    </div>

    <aside className="space-y-4 rounded-2xl border border-[#bcd7da] bg-[#f0f8f8] p-5 sm:p-7" aria-labelledby="estimate-next-step">
      <div aria-live="polite">
        <h2 id="estimate-next-step" className="text-xl font-bold text-[#082142]">
          {readyForReview ? 'Keep the estimates handy' : 'Ask for these two documents'}
        </h2>
        {readyForReview ? <p className="mt-2 text-slate-700">Keep the insurer’s estimate, the contractor’s quote and the payment statement you have. When we follow up, we can discuss which pages will help explain the difference.</p> : <p className="mt-2 text-slate-700">The <strong>itemized repair estimate</strong> shows what work the insurer priced. The <strong>payment breakdown</strong> shows how the amount on the check was calculated.</p>}
      </div>
      <details open={!readyForReview} className="rounded-xl border border-[#bcd7da] bg-white p-4">
        <summary className="cursor-pointer font-bold text-[#082142]">Message to send your insurer</summary>
        <label htmlFor="estimate-document-message" className="sr-only">Draft request for your insurer</label>
        <textarea id="estimate-document-message" readOnly ref={message} rows={6} value={insurerDocumentRequest}
          className="mt-3 w-full resize-y rounded-lg border border-slate-300 bg-slate-50 p-3 text-sm text-slate-800" />
        <button type="button" onClick={copyMessage} className="mt-2 font-bold text-[#006775] underline">Copy message</button>
        <p className="mt-2 text-sm text-slate-700" role="status">{copyStatus}</p>
      </details>
      <p className="text-sm text-slate-700">Prefer to talk? <a href="tel:+13058045489" className="font-bold text-[#006775] underline">Call (305) 804-5489</a>.</p>
    </aside>
  </div>;
}
