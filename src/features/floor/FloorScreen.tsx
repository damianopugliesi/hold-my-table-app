import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { Icon, type IconName } from "@/components/Icon";
import { LoadingState } from "@/components/LoadingState";
import { OfflineBanner } from "@/components/OfflineBanner";
import { ReadOnlyNotice } from "@/components/ReadOnlyNotice";
import { useSession } from "@/features/auth/useSession";
import { useRole } from "@/features/auth/useRole";
import { i18n } from "@/i18n";
import { isNetworkError, traceIdOf } from "@/features/setup/apiProblem";
import { useTheme } from "@/theme";

import { AreaDeleteConfirm, AreaForm } from "./AreaForm";
import { TableDeleteConfirm, TableForm } from "./TableForm";
import {
  useAreas,
  useTables,
  type Area,
  type FailureMessageKey,
  type SheetCallbacks,
  type Table,
} from "./api";

const AREA_ICONS: Record<Area["kind"], IconName> = {
  INDOOR: "table_restaurant",
  OUTDOOR: "deck",
  COUNTER: "countertops",
};

type Dialog =
  | { type: "area-form"; id?: string }
  | { type: "area-delete"; id: string }
  | { type: "table-form"; id?: string }
  | { type: "table-delete"; id: string };

type MenuTarget = { type: "area" | "table"; id: string };
type Focusable = { focus?: () => void };

const bySortOrder = <T extends { sortOrder: number }>(items: T[]) =>
  [...items].sort((a, b) => a.sortOrder - b.sortOrder);

/** Sala (spec 12): areas and their tables, grouped; the OWNER edits, other roles read. */
export function FloorScreen() {
  const { t } = useTranslation("floor", { i18n });
  const { t: tc } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const client = useQueryClient();
  const role = useRole();
  // Same moment as `GET /me`, so the controls are known when the list shows up.
  const { status: sessionStatus } = useSession();
  const areas = useAreas(sessionStatus === "signedIn");
  const tables = useTables(sessionStatus === "signedIn");

  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const [status, setStatus] = useState("");
  const [forbidden, setForbidden] = useState(false);
  const [refusal, setRefusal] = useState<FailureMessageKey | null>(null);
  const menuButtons = useRef<Record<string, Focusable | null>>({});
  const returnFocusTo = useRef<string | null>(null);
  const areaRows = useRef<Record<string, Focusable | null>>({});
  // The first area was just created from the empty state: its opener is gone, focus goes to the row.
  const focusFirstArea = useRef(false);

  // After a sheet closes, focus goes back to the row menu that opened it (web).
  useEffect(() => {
    if (dialog !== null || returnFocusTo.current === null) return;
    menuButtons.current[returnFocusTo.current]?.focus?.();
    returnFocusTo.current = null;
  }, [dialog]);

  const firstAreaId = bySortOrder(areas.data ?? [])[0]?.id;
  useEffect(() => {
    if (!focusFirstArea.current || dialog !== null || firstAreaId === undefined) return;
    areaRows.current[firstAreaId]?.focus?.();
    focusFirstArea.current = false;
  }, [dialog, firstAreaId]);

  const canEdit = role.canEdit && !forbidden;
  const showNotice = forbidden || (!role.isLoading && !role.canEdit);

  const sortedAreas = bySortOrder(areas.data ?? []);
  const tablesOf = (areaId: string) =>
    bySortOrder((tables.data ?? []).filter((table) => table.areaId === areaId));

  const queryErrors = [areas, tables].filter((query) => query.isError);
  const paused = [areas, tables].some(
    (query) => query.fetchStatus === "paused" && query.data === undefined,
  );
  const offline = paused || queryErrors.some((query) => isNetworkError(query.error));
  const hasData = areas.data !== undefined && tables.data !== undefined;
  const refetchAll = () => {
    void areas.refetch();
    void tables.refetch();
  };

  const closeDialog = () => {
    if (menu !== null) returnFocusTo.current = `${menu.type}:${menu.id}`;
    setDialog(null);
    setMenu(null);
  };
  const callbacks: SheetCallbacks = {
    onClose: closeDialog,
    onDone: (outcome) => {
      setStatus(t(outcome === "saved" ? "status.saved" : "status.deleted"));
      if (
        outcome === "saved" &&
        dialog?.type === "area-form" &&
        dialog.id === undefined &&
        (areas.data ?? []).length === 0
      )
        focusFirstArea.current = true;
      closeDialog();
    },
    onGone: () => {
      setStatus(tc("errors.NOT_FOUND"));
      closeDialog();
      void client.invalidateQueries({ queryKey: ["areas"] });
      void client.invalidateQueries({ queryKey: ["tables"] });
    },
    onForbidden: () => {
      setForbidden(true);
      closeDialog();
      void client.invalidateQueries({ queryKey: ["me"] });
    },
    onRefused: (message) => {
      setRefusal(message);
      closeDialog();
    },
  };

  const open = (next: Dialog) => {
    setStatus("");
    setRefusal(null);
    setDialog(next);
  };
  const choose = (target: MenuTarget, action: "edit" | "delete") => {
    // Keep `menu` set until the sheet closes: it tells where focus returns to.
    if (target.type === "area")
      open(
        action === "edit"
          ? { type: "area-form", id: target.id }
          : { type: "area-delete", id: target.id },
      );
    else
      open(
        action === "edit"
          ? { type: "table-form", id: target.id }
          : { type: "table-delete", id: target.id },
      );
  };

  const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    content: {
      width: "100%",
      maxWidth: sizes.contentMaxWidth,
      alignSelf: "center",
      padding: spacing.pageMarginMobile,
      gap: spacing.gutterMd,
    },
    header: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.gutterSm2,
    },
    title: { ...typography.headlineMd, color: colors.onBackground },
    headerActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.gutterSm },
    button: {
      minHeight: sizes.touchTarget,
      paddingHorizontal: spacing.gutterMd,
      borderRadius: radii.default,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.gutterXs,
    },
    buttonSecondary: { borderWidth: 1, borderColor: colors.outline },
    buttonPrimary: { backgroundColor: colors.primary },
    buttonSecondaryText: { ...typography.labelLg, color: colors.onSurface },
    buttonPrimaryText: { ...typography.labelLg, color: colors.onPrimary },
    refusal: {
      padding: spacing.gutterSm2,
      borderRadius: radii.default,
      backgroundColor: colors.errorContainer,
    },
    refusalText: { ...typography.bodyMd, color: colors.onErrorContainer },
    status: { ...typography.labelMd, color: colors.onSurfaceVariant },
    area: {
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.outlineVariant,
      backgroundColor: colors.surfaceContainerLow,
      overflow: "hidden",
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.gutterSm2,
      minHeight: sizes.touchTarget,
      paddingLeft: spacing.gutterMd,
    },
    areaRow: { paddingVertical: spacing.gutterXs, backgroundColor: colors.surfaceContainer },
    tableRow: {
      paddingVertical: spacing.gutterXs,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.outlineVariant,
    },
    rowText: {
      flex: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: spacing.gutterSm,
    },
    areaName: { ...typography.titleMd, color: colors.onSurface },
    meta: { ...typography.labelMd, color: colors.onSurfaceVariant },
    tableLabel: { ...typography.monoMd, color: colors.onSurface },
    tableDetail: { ...typography.bodyMd, color: colors.onSurfaceVariant },
    seats: { ...typography.monoMd, color: colors.onSurface },
    chip: {
      paddingHorizontal: spacing.gutterSm,
      paddingVertical: spacing.gutterXs,
      borderRadius: radii.full,
      backgroundColor: colors.surfaceContainerHigh,
    },
    chipText: { ...typography.labelMd, color: colors.onSurfaceVariant },
    menuButton: {
      width: sizes.touchTarget,
      height: sizes.touchTarget,
      alignItems: "center",
      justifyContent: "center",
    },
    menuItems: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: spacing.gutterSm,
      paddingHorizontal: spacing.gutterMd,
      paddingVertical: spacing.gutterXs,
      backgroundColor: colors.surfaceContainerHigh,
    },
    menuItem: {
      minHeight: sizes.touchTarget,
      paddingHorizontal: spacing.gutterMd,
      justifyContent: "center",
    },
    menuItemText: { ...typography.labelLg, color: colors.onSurface },
    menuItemDanger: { ...typography.labelLg, color: colors.error },
    noTables: { ...typography.bodyMd, color: colors.onSurfaceVariant, padding: spacing.gutterMd },
    retry: {
      minHeight: sizes.touchTarget,
      alignSelf: "center",
      paddingHorizontal: spacing.gutterLg,
      justifyContent: "center",
    },
    retryText: { ...typography.labelLg, color: colors.primary },
  });

  const renderMenu = (type: "area" | "table", id: string, name: string) => {
    const expanded = menu?.type === type && menu.id === id;
    const label = t(type === "area" ? "area.menu" : "table.menu", { name });
    return (
      <Pressable
        ref={(node) => {
          menuButtons.current[`${type}:${id}`] = node as unknown as Focusable | null;
        }}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded }}
        onPress={() => setMenu(expanded ? null : { type, id })}
        style={styles.menuButton}
      >
        <Icon name="more_vert" color={colors.onSurfaceVariant} />
      </Pressable>
    );
  };
  const renderMenuItems = (type: "area" | "table", id: string, name: string) =>
    dialog === null && menu?.type === type && menu.id === id ? (
      <View style={styles.menuItems}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("menu.edit", { name })}
          onPress={() => choose({ type, id }, "edit")}
          style={styles.menuItem}
        >
          <Text style={styles.menuItemText}>{t("menu.editText")}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("menu.delete", { name })}
          onPress={() => choose({ type, id }, "delete")}
          style={styles.menuItem}
        >
          <Text style={styles.menuItemDanger}>{t("menu.deleteText")}</Text>
        </Pressable>
      </View>
    ) : null;

  const renderTable = (table: Table) => (
    <View key={table.id}>
      <View testID={`floor-table-${table.id}`} style={[styles.row, styles.tableRow]}>
        <View style={styles.rowText}>
          <Text style={styles.tableLabel}>{table.label}</Text>
          <Text style={styles.tableDetail}>{t(`table.kind.${table.kind}`)}</Text>
          {table.kind === "COUNTER" ? (
            <>
              <Text style={styles.seats}>{t("table.counterSeats", { seats: table.maxSeats })}</Text>
              {table.maxPartySize == null ? null : (
                <Text style={styles.tableDetail}>
                  {t("table.maxPerParty", { max: table.maxPartySize })}
                </Text>
              )}
            </>
          ) : (
            <Text style={styles.seats}>
              {t("table.seats", { min: table.minSeats, max: table.maxSeats })}
            </Text>
          )}
          {table.active ? null : (
            <View style={styles.chip}>
              <Text style={styles.chipText}>{t("table.inactive")}</Text>
            </View>
          )}
        </View>
        {canEdit ? renderMenu("table", table.id, table.label) : null}
      </View>
      {canEdit ? renderMenuItems("table", table.id, table.label) : null}
    </View>
  );

  const renderArea = (area: Area) => {
    const own = tablesOf(area.id);
    return (
      <View key={area.id} style={styles.area}>
        <View
          ref={(node) => {
            areaRows.current[area.id] = node as unknown as Focusable | null;
          }}
          testID={`floor-area-${area.id}`}
          tabIndex={-1}
          style={[styles.row, styles.areaRow]}
        >
          <Icon name={AREA_ICONS[area.kind]} color={colors.onSurfaceVariant} />
          <View style={styles.rowText}>
            <Text accessibilityRole="header" style={styles.areaName}>
              {area.name}
            </Text>
            <Text style={styles.meta}>{t("area.tableCount", { count: own.length })}</Text>
          </View>
          {canEdit ? renderMenu("area", area.id, area.name) : null}
        </View>
        {canEdit ? renderMenuItems("area", area.id, area.name) : null}
        {own.length === 0 ? (
          <Text style={styles.noTables}>{t("area.noTables")}</Text>
        ) : (
          own.map(renderTable)
        )}
      </View>
    );
  };

  const button = (label: string, onPress: () => void, variant: "primary" | "secondary") => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.button, variant === "primary" ? styles.buttonPrimary : styles.buttonSecondary]}
    >
      <Icon
        name="add"
        size={sizes.iconSm}
        color={variant === "primary" ? colors.onPrimary : colors.onSurface}
      />
      <Text style={variant === "primary" ? styles.buttonPrimaryText : styles.buttonSecondaryText}>
        {label}
      </Text>
    </Pressable>
  );

  const failedQuery = queryErrors[0];
  let body;
  if (!hasData && failedQuery === undefined) body = <LoadingState />;
  else if (!hasData && !offline)
    body = <ErrorState onRetry={refetchAll} traceId={traceIdOf(failedQuery?.error)} />;
  else if (!hasData)
    body = (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tc("state.retry")}
        onPress={refetchAll}
        style={styles.retry}
      >
        <Text style={styles.retryText}>{tc("state.retry")}</Text>
      </Pressable>
    );
  else if (sortedAreas.length === 0)
    body = (
      <EmptyState
        title={t("empty.title")}
        message={t("empty.message")}
        icon={
          <Icon name="table_restaurant" size={sizes.iconMd * 2} color={colors.onSurfaceVariant} />
        }
        action={
          canEdit ? { label: t("area.add"), onPress: () => open({ type: "area-form" }) } : undefined
        }
      />
    );
  else body = <View style={{ gap: spacing.gutterMd }}>{sortedAreas.map(renderArea)}</View>;

  const dialogArea =
    dialog?.type === "area-form" || dialog?.type === "area-delete"
      ? sortedAreas.find((area) => area.id === dialog.id)
      : undefined;
  const dialogTable =
    dialog?.type === "table-form" || dialog?.type === "table-delete"
      ? (tables.data ?? []).find((table) => table.id === dialog.id)
      : undefined;

  return (
    <View testID="floor-screen" style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            {t("title")}
          </Text>
          {canEdit && hasData && sortedAreas.length > 0 ? (
            <View style={styles.headerActions}>
              {button(t("area.add"), () => open({ type: "area-form" }), "secondary")}
              {button(t("table.add"), () => open({ type: "table-form" }), "primary")}
            </View>
          ) : null}
        </View>
        <OfflineBanner offline={offline} />
        {showNotice ? <ReadOnlyNotice /> : null}
        {refusal === null ? null : (
          <View testID="floor-form-error" accessibilityRole="alert" style={styles.refusal}>
            <Text style={styles.refusalText}>{i18n.t(refusal)}</Text>
          </View>
        )}
        <View testID="floor-status" accessibilityLiveRegion="polite">
          {status === "" ? null : <Text style={styles.status}>{status}</Text>}
        </View>
        {body}
      </ScrollView>

      {canEdit &&
      dialog?.type === "area-form" &&
      (dialog.id === undefined || dialogArea !== undefined) ? (
        <AreaForm area={dialogArea} {...callbacks} />
      ) : null}
      {canEdit && dialog?.type === "area-delete" && dialogArea !== undefined ? (
        <AreaDeleteConfirm area={dialogArea} {...callbacks} />
      ) : null}
      {canEdit &&
      dialog?.type === "table-form" &&
      (dialog.id === undefined || dialogTable !== undefined) ? (
        <TableForm areas={sortedAreas} table={dialogTable} {...callbacks} />
      ) : null}
      {canEdit && dialog?.type === "table-delete" && dialogTable !== undefined ? (
        <TableDeleteConfirm table={dialogTable} {...callbacks} />
      ) : null}
    </View>
  );
}
