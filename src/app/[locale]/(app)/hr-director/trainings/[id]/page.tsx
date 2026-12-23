import { setRequestLocale } from "next-intl/server";

import { TrainingDetail } from "@/components/trainings/training-detail";

export default async function Page({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <TrainingDetail trainingId={id} />;
}
