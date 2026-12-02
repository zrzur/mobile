import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { describeError } from "@/auth/errorText";
import { longDate } from "@/chat/time";
import { useClient } from "@/client/ClientProvider";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup } from "@/ui/app/parts";
import { AText } from "@/ui/auth/parts";
import { BadgeMark as BadgeArt } from "@/ui/profile/parts";

import { InlineError, SettingsSection, SmallButton, Toggle } from "../parts";
import { ApplicationsSection } from "../programs/ApplicationsSection";
import { ProgramSheet } from "../programs/ProgramSheet";
import { type BadgeApplication, type ProgramId, applicationsOpen, programOf, programsApi } from "../programs/programsApi";
import { BugReportSheet } from "./Feedback";
import { useBadgeText } from "./profile-badge-text";
import { type BadgeMeta, type OwnBadge, badgeMeta, collectable, earnable, endReason, heldBadges, pastBadges } from "./profile-logic";
import { Pill, TextButton, useLoad } from "./profile-parts";
import { radius } from "@/theme/tokens";

type MyBadges = {
  badges: OwnBadge[];
  creator: { standing?: string | null; can_submit: boolean; published: number; eligible: boolean; super_creator_designs: number };
  bugs: { verified: number; security_verified: number; elite_verified: number };
  beta?: { status: string; features: string[]; joined_at?: number | null; ended_at?: number | null; contributions: number } | null;
  plus: boolean;
  permissions: string[];
  privileged: boolean;
};

/**
 * A badge mark: the badge's own art (web BadgeGlyph, the same pins the
 * profile shows). `quiet` (a hidden or not yet earned badge) dims it.
 */
function BadgeMark({ meta, size, quiet }: { meta: BadgeMeta | undefined; size: number; quiet?: boolean }) {
  return (
    <View testID="badge-art" style={{ width: size, height: size, opacity: quiet ? 0.45 : 1 }}>
      <BadgeArt id={meta?.id ?? ""} size={size} />
    </View>
  );
}

/** One badge row: mark, name with pills, description and meta, control */
function BadgeRow({ meta, title, pills, description, control, first }: { meta?: BadgeMeta; title: string; pills: string[]; description: string; control?: React.ReactNode; first?: boolean }) {
  const { palette } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderTopWidth: first ? 0 : 1, borderTopColor: palette.borderSubtle }}>
      <BadgeMark meta={meta} size={32} />
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <AText variant="label" weight="semibold" color={palette.fg}>
            {title}
          </AText>
          {pills.map((p) => (
            <Pill key={p} label={p} />
          ))}
        </View>
        {description ? (
          <AText variant="small" color={palette.muted}>
            {description}
          </AText>
        ) : null}
      </View>
      {control}
    </View>
  );
}

/** Tab "Badges" (web MyBadges): your collection, programs, what to earn */
export function BadgesTab() {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const text = useBadgeText();
  const bits = useSolid(useCallback(() => (client.ready() ? (client.user?.badges ?? 0) : 0), [client]));
  const fetchBadges = useCallback(async () => {
    const mine = await client.api.raw<MyBadges>("get", "/badges/@me");
    return { mine, now: Date.now() };
  }, [client]);
  const loaded = useLoad(fetchBadges);
  const data = loaded.data?.mine ?? null;
  const now = loaded.data?.now ?? 0;
  const loadError = loaded.error;
  const load = loaded.reload;
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  // badge programs people apply for (Partner, Verified Bot Developer,
  // Content Creator; Verified Server is in server settings): your
  // applications, and the one being written. Only while the server lets
  // people apply from the app (`badge_applications`), as on the web.
  const open = applicationsOpen(client);
  const [applications, setApplications] = useState<BadgeApplication[]>();
  const [applying, setApplying] = useState<{ program: ProgramId; application?: BadgeApplication }>();
  const [applicationsTick, setApplicationsTick] = useState(0);
  const refetchApplications = useCallback(() => setApplicationsTick((n) => n + 1), []);
  useEffect(() => {
    if (!open) return;
    let live = true;
    programsApi
      .mine(client)
      .catch(() => [] as BadgeApplication[])
      .then((list) => live && setApplications(list));
    return () => {
      live = false;
    };
  }, [client, open, applicationsTick]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      await load();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  if (loadError && !data) {
    return (
      <View accessibilityRole="alert" style={{ padding: 16, borderRadius: radius.lg, backgroundColor: palette.field, gap: 8, alignItems: "center" }}>
        <AText variant="label" color={palette.fg} style={{ textAlign: "center" }}>
          {describeError(loadError)}
        </AText>
        <SmallButton label={t`Try again`} onPress={() => void load()} testID="badges-retry" />
      </View>
    );
  }
  if (!data) {
    return (
      <View accessibilityLabel={t`Loading…`} style={{ paddingVertical: 48, alignItems: "center" }}>
        <ActivityIndicator color={palette.muted} />
      </View>
    );
  }

  const date = (ms: number | null | undefined) => (ms ? longDate(new Date(ms), i18n.locale) : "");
  const tierLabel = (tier: number) => (tier === 2 ? t`Top tier` : tier === 1 ? t`Rare` : undefined);
  const held = heldBadges(data, bits, now);
  const total = collectable().length;
  const count = held.length;
  const past = pastBadges(data, now);
  const standing = data.creator.standing;
  const beta = data.beta ?? undefined;
  const standingLabel = standing ? ({ Active: t`Active creator`, Suspended: t`Suspended`, Revoked: t`Revoked` } as Record<string, string>)[standing] : undefined;
  const betaLabel = beta
    ? ({ Requested: t`Waiting for approval`, Invited: t`Invited`, Active: t`Active tester`, Removed: t`Not in the program`, Completed: t`Completed` } as Record<string, string>)[beta.status]
    : undefined;

  const pillsOf = (m: BadgeMeta) => [tierLabel(m.tier), m.retired ? t`Historical` : undefined].filter((p): p is string => !!p);

  const creatorText = (() => {
    if (!standing)
      return t`Creators make profile designs and decorations. The Zrzur team invites creators; making bots is separate and never needs this.`;
    const n = data.creator.published;
    const k = data.creator.super_creator_designs;
    const next = data.creator.eligible ? t`Super Creator is chosen by the team after at least ${k} published designs.` : t`Publish a design to get the Creator badge.`;
    return `${t`Published designs: ${n}`} · ${next}`;
  })();

  const betaText = (() => {
    if (beta?.status === "Active") {
      if (!beta.features.length) return t`No beta features are open to you right now.`;
      const list = beta.features.join(", ");
      return t`Beta features you can use: ${list}`;
    }
    if (beta) return t`The team will let you know when you are in.`;
    return t`The beta is closed: ask to join and the team may invite you.`;
  })();

  const verified = data.bugs.verified;
  const held_ = count;

  return (
    <View style={{ gap: 32 }} testID="badges-tab">
      <InlineError message={error} />

      <View style={{ padding: 16, borderRadius: radius.lg, backgroundColor: palette.field, gap: 12 }}>
        <View style={{ gap: 2 }}>
          <AText variant="subheadingTight" weight="semibold" color={palette.header} accessibilityRole="header">
            {t`Your collection`}
          </AText>
          <AText variant="label" color={palette.muted}>
            {(() => {
              const held = held_;
              const collectable = total;
              return t`${held} of ${collectable} badges`;
            })()}
          </AText>
        </View>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={t`Badges collected`}
          accessibilityValue={{ min: 0, max: total, now: count }}
          style={{ height: 8, borderRadius: radius.full, backgroundColor: palette.tonal, overflow: "hidden" }}
        >
          <View style={{ width: `${Math.min(100, (count / Math.max(1, total)) * 100)}%`, height: 8, borderRadius: radius.full, backgroundColor: palette.accent }} />
        </View>
        {held.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            {held.map((h) => (
              <View key={h.meta.id} style={{ width: 72, alignItems: "center", gap: 8 }}>
                <BadgeMark meta={h.meta} size={48} quiet={h.grant?.hidden} />
                <AText variant="caption" color={palette.fg2} numberOfLines={2} style={{ textAlign: "center" }}>
                  {text(h.meta.id).name}
                </AText>
              </View>
            ))}
          </View>
        ) : (
          <AText variant="label" color={palette.muted}>
            {t`No badges yet. Each one below says how to earn it.`}
          </AText>
        )}
      </View>

      {held.length ? (
        <SettingsSection title={t`Your badges`} description={t`Turn a badge off to hide it from your profile.`}>
          <RowGroup>
            {held.map((h, i) => {
              const grant = h.grant;
              let meta = "";
              if (grant) {
                const earnedOn = date(grant.granted_at);
                meta = (() => {
                  const date = earnedOn;
                  return t`Earned ${date}`;
                })();
                if (grant.expires_at) {
                  const untilOn = date(grant.expires_at);
                  meta += ` · ${(() => {
                    const date = untilOn;
                    return t`Until ${date}`;
                  })()}`;
                }
              } else meta = t`Given automatically`;
              const desc = [text(h.meta.id).description, meta].filter(Boolean).join("\n");
              return (
                <BadgeRow
                  key={h.meta.id}
                  first={i === 0}
                  meta={h.meta}
                  title={text(h.meta.id).name}
                  pills={pillsOf(h.meta)}
                  description={desc}
                  control={
                    grant ? (
                      <Toggle
                        label={text(h.meta.id).name}
                        value={!grant.hidden}
                        disabled={busy}
                        onChange={() => void run(() => client.api.raw("patch", `/badges/@me/${h.meta.id}`, { hidden: !grant.hidden }))}
                        testID={`badge-toggle-${h.meta.id}`}
                      />
                    ) : undefined
                  }
                />
              );
            })}
          </RowGroup>
        </SettingsSection>
      ) : null}

      <SettingsSection title={t`Programs`}>
        <RowGroup>
          <BadgeRow first meta={badgeMeta("creator")} title={t`Creator program`} pills={standingLabel ? [standingLabel] : []} description={creatorText} />
          <BadgeRow meta={badgeMeta("beta_tester")} title={t`Beta program`} pills={betaLabel ? [betaLabel] : []} description={betaText} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, paddingHorizontal: 16, paddingBottom: 12 }}>
            {!beta ? <SmallButton label={t`Ask to join`} disabled={busy} onPress={() => void run(() => client.api.raw("post", "/beta/@me/request"))} testID="beta-request" /> : null}
            {beta?.status === "Invited" ? <SmallButton primary label={t`Accept invitation`} disabled={busy} onPress={() => void run(() => client.api.raw("post", "/beta/@me/accept"))} testID="beta-accept" /> : null}
            {beta?.status === "Active" ? <SmallButton label={t`Send feedback`} onPress={() => setReporting(true)} testID="beta-feedback" /> : null}
            {beta && ["Active", "Invited", "Requested"].includes(beta.status) ? (
              <TextButton label={t`Leave the beta`} disabled={busy} onPress={() => void run(() => client.api.raw("post", "/beta/@me/leave"))} testID="beta-leave" />
            ) : null}
          </View>
          <BadgeRow
            meta={badgeMeta("bug_hunter")}
            title={t`Bug reports`}
            pills={[t`Verified: ${verified}`]}
            description={t`Bug Hunter comes with your first verified report. Security reports stay private and never appear on your profile.`}
          />
          <View style={{ flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: 16, paddingBottom: 12 }}>
            <SmallButton label={t`Report a bug`} onPress={() => setReporting(true)} testID="report-bug" />
          </View>
        </RowGroup>
      </SettingsSection>

      <View style={{ gap: 12 }}>
        <AText variant="subheadingTight" weight="semibold" color={palette.header} accessibilityRole="header">
          {t`Badges you can earn`}
        </AText>
        <View style={{ flexDirection: "row" }}>
          {/* the guide is its own page (web MyBadges: settings close first; here it pushes over them) */}
          <TextButton label={t`How every badge is earned`} onPress={() => router.push("/badges")} testID="badge-guide-link" />
        </View>
        <View style={{ gap: 8 }}>
          {earnable(held).map((b) => {
            const program = open ? programOf(b.id) : undefined;
            return (
            <View key={b.id} style={{ flexDirection: "row", gap: 12, alignItems: "center", padding: 16, borderRadius: radius.lg, backgroundColor: palette.field }}>
              <BadgeMark meta={b} size={40} quiet />
              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                  <AText variant="bodyTight" weight="semibold" color={palette.fg}>
                    {text(b.id).name}
                  </AText>
                  {tierLabel(b.tier) ? <Pill label={tierLabel(b.tier) as string} /> : null}
                </View>
                <AText variant="small" color={palette.muted}>
                  {text(b.id).earn}
                </AText>
                {program ? (
                  <View style={{ flexDirection: "row", paddingTop: 4 }}>
                    <SmallButton label={t`Check and apply`} onPress={() => setApplying({ program })} testID={`apply-${program}`} />
                  </View>
                ) : null}
              </View>
            </View>
            );
          })}
        </View>
      </View>

      {open && applications?.length ? (
        <ApplicationsSection applications={applications} onContinue={(application) => setApplying({ program: application.program, application })} onChanged={refetchApplications} />
      ) : null}

      {past.length ? (
        <SettingsSection title={t`Past badges`}>
          <RowGroup>
            {past.map((g, i) => {
              const granted = date(g.granted_at);
              const ended = date(g.revoked_at ?? g.expires_at ?? undefined);
              const reason = endReason(g);
              return (
                <BadgeRow
                  key={`${g.badge}-${g.granted_at}`}
                  first={i === 0}
                  meta={badgeMeta(g.badge)}
                  title={text(g.badge).name}
                  pills={[]}
                  description={t`${granted} – ${ended}`}
                  control={<Pill label={reason === "expired" ? t`Expired` : reason === "ineligible" ? t`No longer eligible` : t`Removed`} />}
                />
              );
            })}
          </RowGroup>
        </SettingsSection>
      ) : null}

      {applying ? (
        <ProgramSheet
          program={applying.program}
          application={applying.application}
          onClose={() => {
            setApplying(undefined);
            refetchApplications();
          }}
        />
      ) : null}
      {reporting ? <BugReportSheet onClose={() => setReporting(false)} beta={beta?.status === "Active" ? beta.features : []} /> : null}
    </View>
  );
}

