import { setRequestLocale } from "next-intl/server";

import { ReviewDetail } from "@/components/reviews/review-detail";

export default async function Page({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <ReviewDetail reviewId={id} />;
}
