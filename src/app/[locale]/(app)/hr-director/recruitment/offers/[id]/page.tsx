import { setRequestLocale } from "next-intl/server";

import { OfferDetail } from "@/components/recruitment/offer-detail";

export default async function Page({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <OfferDetail offerId={id} />;
}
