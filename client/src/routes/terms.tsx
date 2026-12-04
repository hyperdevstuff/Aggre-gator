import { createFileRoute, Link } from "@tanstack/react-router";
import {
  LegalList,
  LegalPage,
  LegalSection,
} from "@/components/legal/legal-page";
import { LEGAL } from "@/lib/legal";

export const Route = createFileRoute("/terms")({
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      summary="These terms govern your use of Aggregator. They cover what you may store, what happens when you publish a collection, and the status of paid plans."
    >
      <LegalSection id="agreement" title="1. The agreement">
        <p>
          Aggregator (the &ldquo;service&rdquo;) is operated by{" "}
          {LEGAL.operator} (&ldquo;we&rdquo;, &ldquo;us&rdquo;). By creating an
          account or using the service you agree to these terms. If you do not
          agree, do not use the service.
        </p>
      </LegalSection>

      <LegalSection id="the-service" title="2. What the service is">
        <p>
          Aggregator is a bookmark manager. You save links, organise them into
          collections, and may publish a collection as a page other people can
          visit. We host the software and your data; we do not review, endorse
          or moderate what you save before you save it.
        </p>
        <p>
          The service is provided as-is. Features may be added, changed or
          removed, and we will give reasonable notice of any change that
          materially reduces what a paid plan includes.
        </p>
      </LegalSection>

      <LegalSection id="accounts" title="3. Your account">
        <LegalList>
          <li>
            You must be at least 16 years old to create an account.
          </li>
          <li>
            You are responsible for keeping your credentials secure, and for
            everything done through your account.
          </li>
          <li>
            Give us accurate information.
          </li>
          <li>
            Tell us promptly at {LEGAL.supportEmail} if you believe your account
            has been compromised.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection id="your-content" title="4. The content you save">
        <p>
          You keep ownership of everything you save &mdash; links, titles,
          notes, tags and collections. We claim no ownership over it.
        </p>
        <p>
          To run the service we need a limited licence to store your content,
          produce the metadata we display (such as a page title and cover
          image), and serve it back to you and to anyone you have made it
          visible to. That licence exists only to operate the service, and ends
          when the content is deleted.
        </p>
        <p>
          You are responsible for what you save. Do not save content you have no
          right to store, and do not use the service to keep a copy of material
          you are not licensed to keep.
        </p>
      </LegalSection>

      <LegalSection id="public-collections" title="5. Public listings and share links">
        <p>
          Public collections can appear on your profile and in Explore; unlisted
          collections are accessible by their link but are not listed there.
          An active share code gives anyone with the link access to the shared
          collection and all its descendants, including private descendants,
          regardless of their visibility settings. Disable the share link to
          stop access through that code. People may retain copies or previews.
        </p>
        <p>
          Publishing does not transfer ownership, and it does not make us the
          publisher of your content. It remains yours and remains your
          responsibility.
        </p>
      </LegalSection>

      <LegalSection id="acceptable-use" title="6. Acceptable use">
        <p>You may not use the service to:</p>
        <LegalList>
          <li>
            store or publish content that is unlawful, infringing, defamatory,
            harassing, hateful, or that sexualises minors;
          </li>
          <li>
            distribute malware, phishing pages, or links whose purpose is to
            deceive the person opening them;
          </li>
          <li>
            publish collections whose purpose is search-engine manipulation,
            affiliate spam or bulk link farming;
          </li>
          <li>
            scrape, crawl or automate requests against the service beyond
            ordinary use, or attempt to bypass its rate limits;
          </li>
          <li>
            probe, scan or test the security of the service without our written
            permission;
          </li>
          <li>
            impersonate another person, or misrepresent an affiliation you do
            not have.
          </li>
        </LegalList>
        <p>
          We may remove content or suspend an account that breaches these rules.
          Where it is reasonable to do so we will tell you why.
        </p>
      </LegalSection>

      <LegalSection id="plans" title="7. Plans and payment">
        <p>
          Pro is not currently available to buy. If paid plans become available,
          their price, payment and cancellation terms will be provided before
          purchase. No collection limits are currently enforced by plan.
        </p>
        <p>
          See our{" "}
          <Link
            to="/refunds"
            className="font-medium text-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            Refund Policy
          </Link>{" "}
          for the proposed policy if paid plans become available. Contact us at{" "}
          {LEGAL.supportEmail} with questions.
        </p>
      </LegalSection>

      <LegalSection id="availability" title="8. Availability">
        <p>
          We aim to keep the service available, but we do not promise
          uninterrupted access. Maintenance, a hosting or database provider
          outage, or a security response may interrupt it. Do not treat
          Aggregator as the only copy of anything you cannot afford to lose.
        </p>
      </LegalSection>

      <LegalSection id="termination" title="9. Suspension and termination">
        <p>
          You may stop using the service at any time and ask us to delete your
          account. We may suspend or terminate an account that materially
          breaches these terms, that we are required to act against by law, or
          that exposes the service or other users to harm.
        </p>
      </LegalSection>

      <LegalSection id="disclaimers" title="10. Disclaimers">
        <p>
          The service is provided &ldquo;as is&rdquo; and &ldquo;as
          available&rdquo;, without warranties of any kind to the extent
          permitted by law. We do not warrant that metadata we fetch from a
          saved link is accurate, that a saved link will still resolve, or that
          the service will meet a particular requirement.
        </p>
        <p>
          Nothing in these terms excludes a warranty or right that cannot be
          excluded under the law that applies to you.
        </p>
      </LegalSection>

      <LegalSection id="liability" title="11. Limitation of liability">
        <p>
          To the extent permitted by law, we are not liable for indirect or
          consequential loss, loss of profit, or loss of data that you did not
          keep another copy of. Our total liability for any claim relating to
          the service is limited to the greater of the amount you paid us in the
          twelve months before the claim, or USD 50.
        </p>
      </LegalSection>

      <LegalSection id="law" title="12. Governing law">
        <p>
          These terms are governed by the laws of {LEGAL.jurisdiction}, and the
          courts of that jurisdiction have exclusive jurisdiction over any
          dispute, without affecting any right you have to bring a claim in your
          own country of residence as a consumer.
        </p>
      </LegalSection>

      <LegalSection id="changes" title="13. Changes to these terms">
        <p>
          We may update these terms. If a change materially affects your rights
          or a paid plan, we will tell you by email or in the app before it
          takes effect. Continuing to use the service after that date means you
          accept the updated terms.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
