import { OFFER_QUESTIONS, type OfferDetails } from "@/lib/offer-details";

/** 기업이 제안하면서 설명한 것 */
export function OfferDetailList({ offer }: { offer: OfferDetails }) {
  const answers = OFFER_QUESTIONS.filter(({ name }) => offer[name]);
  if (answers.length === 0) return null;
  return (
    <dl className="mt-5 grid gap-4">
      {answers.map(({ name, label }) => (
        <div key={name}>
          <dt className="font-bold">{label}</dt>
          <dd className="mt-0.5 break-words whitespace-pre-line">
            {offer[name]}
          </dd>
        </div>
      ))}
    </dl>
  );
}
