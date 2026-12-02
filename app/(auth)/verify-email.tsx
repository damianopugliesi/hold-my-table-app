import { useTranslation } from "react-i18next";

import { PlaceholderScreen } from "@/components/PlaceholderScreen";
import { i18n } from "@/i18n";

export default function VerifyEmailRoute() {
  const { t } = useTranslation("auth", { i18n });
  return <PlaceholderScreen title={t("verifyEmail.title")} />;
}
