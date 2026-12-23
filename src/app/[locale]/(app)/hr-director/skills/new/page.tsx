import { setRequestLocale } from "next-intl/server";

import { NewSkillForm } from "@/components/skills/new-skill-form";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <NewSkillForm />;
}
