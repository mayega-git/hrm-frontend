import { setRequestLocale } from "next-intl/server";

import { CandidateDetail } from "@/components/recruitment/candidate-detail";

export default async function Page({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <CandidateDetail applicationId={id} />;
}
