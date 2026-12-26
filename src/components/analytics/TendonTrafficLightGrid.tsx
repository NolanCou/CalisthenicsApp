import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { deduplicateByCalendarDay, type TendonTrafficLightResult } from '../../domain/index.js';
import type { TendonCheckin, TendonZone, TrafficLight } from '../../domain/schemas.js';
import { Card, SectionHeader } from '../ui/Primitives.tsx';
import {
  TENDON_ZONE_LABELS,
  TRAFFIC_LIGHT_LABELS,
  formatShortDate,
  getTrafficLightColor,
} from '../ui/domain-labels.ts';

interface TendonTrafficLightGridProps {
  checkins: TendonCheckin[];
  tendonSummary: TendonTrafficLightResult;
}

const ZONES: TendonZone[] = [
  'anterior_shoulders',
  'elbows_biceps',
  'wrists',
  'fingers_forearms',
];

function getZoneValue(checkin: TendonCheckin, zone: TendonZone): TrafficLight {
  if (zone === 'anterior_shoulders') return checkin.anteriorShoulders;
  if (zone === 'elbows_biceps') return checkin.elbowsBiceps;
  if (zone === 'wrists') return checkin.wrists;
  return checkin.fingersForearms;
}

export function TendonTrafficLightGrid({
  checkins,
  tendonSummary,
}: TendonTrafficLightGridProps) {
  const recent = deduplicateByCalendarDay(checkins)
    .sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
    .slice(-8);

  const hasAlert = tendonSummary.activeAlerts.length > 0;

  return (
    <Card id="tendon-traffic-grid-card">
      <SectionHeader
        title="Feux tendineux (4 semaines)"
        subtitle="Suivi préventif des 4 zones sensibles."
        action={
          hasAlert ? (
            <AlertTriangle size={20} style={{ color: 'var(--danger)' }} />
          ) : (
            <ShieldCheck size={20} style={{ color: 'var(--ok)' }} />
          )
        }
      />

      {hasAlert ? (
        <div
          id="tendon-alert-banner"
          className="mb-3 space-y-1.5 rounded-2xl border p-3 text-xs font-semibold leading-snug"
          style={{
            backgroundColor: 'var(--danger-soft)',
            borderColor: 'var(--danger)',
            color: 'var(--danger)',
          }}
        >
          {tendonSummary.activeAlerts.map((alert) => (
            <div key={alert.zone} className="flex items-start gap-2">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>{alert.message}</span>
            </div>
          ))}
        </div>
      ) : null}

      {recent.length === 0 ? (
        <p className="text-xs" style={{ color: 'var(--muted)' }}>
          Aucun relevé pour le moment. Fais ton premier check-in avant ta séance.
        </p>
      ) : (
        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full border-separate border-spacing-y-2 text-left">
            <thead>
              <tr>
                <th className="pr-2 text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                  Zone
                </th>
                {recent.map((c) => (
                  <th
                    key={c.id}
                    className="font-mono-num px-1 text-center text-[10px] font-bold"
                    style={{ color: 'var(--muted)' }}
                  >
                    {formatShortDate(c.loggedAt)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ZONES.map((zone) => (
                <tr key={zone}>
                  <td
                    className="pr-2 text-xs font-bold whitespace-nowrap"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    {TENDON_ZONE_LABELS[zone].shortLabel}
                  </td>
                  {recent.map((c) => {
                    const state = getZoneValue(c, zone);
                    const colors = getTrafficLightColor(state);
                    return (
                      <td key={`${zone}-${c.id}`} className="px-1 text-center">
                        <span
                          title={`${TENDON_ZONE_LABELS[zone].label} : ${TRAFFIC_LIGHT_LABELS[state]}`}
                          aria-label={`${TENDON_ZONE_LABELS[zone].label} ${TRAFFIC_LIGHT_LABELS[state]}`}
                          className="mx-auto block h-7 w-7 rounded-lg border"
                          style={{
                            backgroundColor: colors.bg,
                            borderColor: colors.fg,
                          }}
                        >
                          <span
                            className="mx-auto mt-2 block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: colors.dot }}
                          />
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
