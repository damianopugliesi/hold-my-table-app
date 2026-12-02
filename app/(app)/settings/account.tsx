import { useTranslation } from "react-i18next";

import { PlaceholderScreen } from "@/components/PlaceholderScreen";
import { i18n } from "@/i18n";

export default function SettingsAccountRoute() {
  const { t } = useTranslation("settings", { i18n });
  return <PlaceholderScreen title={t("account.title")} />;
}
