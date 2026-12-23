import { setRequestLocale } from "next-intl/server";

import { OfferDetail } from "@/components/recruitment/offer-detail";

export default async function ManagerOfferDetailPage({
  params,
}: PageProps<"/[locale]/manager/recruitment/offers/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <OfferDetail offerId={id} />;
}
