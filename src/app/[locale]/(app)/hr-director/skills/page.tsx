import { setRequestLocale } from "next-intl/server";

import { SkillsOverview } from "@/components/skills/skills-overview";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <SkillsOverview />;
}
