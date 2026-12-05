import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, LegalSection } from "@/components/legal/legal-page";
import { LEGAL } from "@/lib/legal";

export const Route = createFileRoute("/refunds")({ component: RefundsPage });

function RefundsPage() {
  return (
    <LegalPage title="Refund Policy" summary="Pro is not currently available to buy.">
      <LegalSection id="future" title="Future paid plans">
        <p>
          If paid plans become available, we propose a {LEGAL.refundDays}-day
          window after an initial charge or renewal to request a full refund,
          without needing to give a reason. These are proposed terms, not a
          currently operating refund process. Final payment, cancellation and
          refund terms will be provided before purchase.
        </p>
        <p>
          If paid plans launch, we intend refunds to return to the original
          payment method. Cancellation would stop future renewals; a refund
          would return a previous charge. Processing times and any effects on
          paid features will be explained before checkout becomes available.
        </p>
      </LegalSection>
      <LegalSection id="rights" title="Your rights">
        <p>Any applicable consumer rights remain unaffected.</p>
      </LegalSection>
    </LegalPage>
  );
}
