import { setRequestLocale } from "next-intl/server";

import { NewTrainingForm } from "@/components/trainings/new-training-form";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <NewTrainingForm />;
}
