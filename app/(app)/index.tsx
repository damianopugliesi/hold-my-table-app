import { useTranslation } from "react-i18next";

import { PlaceholderScreen } from "@/components/PlaceholderScreen";
import { i18n } from "@/i18n";

export default function TodayRoute() {
  const { t } = useTranslation("today", { i18n });
  return <PlaceholderScreen title={t("title")} />;
}
