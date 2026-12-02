import { useTranslation } from "react-i18next";

import { PlaceholderScreen } from "@/components/PlaceholderScreen";
import { i18n } from "@/i18n";

export default function ReservationDetailRoute() {
  const { t } = useTranslation("reservations", { i18n });
  return <PlaceholderScreen title={t("detail.title")} />;
}
