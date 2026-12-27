import {
  formatRelationshipLabel,
  getMedicineTimelineForPatient,
  getPrescriptionsForPatient,
} from '@/family/family-store';
import {
  getAdherenceForPatient,
  getRemindersForPatient,
} from '@/family/reminder-store';
import type {
  AdherenceAction,
  AdherenceLog,
  MedicineHistoryRecord,
  MedicineReminder,
  PatientProfile,
  PrescriptionDocument,
} from '@/types';

export type TodayReminderStatus = 'taken' | 'skipped' | 'snoozed' | 'pending';

export interface TodayFamilyReminderItem {
  reminder: MedicineReminder;
  patient: PatientProfile;
  status: TodayReminderStatus;
  lastActionTime?: string;
}

export interface DailyAdherenceSummary {
  total: number;
  taken: number;
  pending: number;
  skipped: number;
  snoozed: number;
}

export interface PatientDashboardSummary {
  patient: PatientProfile;
  relationshipLabel: string;
  activeMedicinesCount: number;
  upcomingRemindersCount: number;
  prescriptionCount: number;
  historyCount: number;
  todayTakenCount: number;
  todayTotalCount: number;
  latestMedicine?: MedicineHistoryRecord;
}

export interface FamilyActivityItem {
  id: string;
  kind: 'prescription' | 'medicine_history' | 'adherence';
  patientId: string;
  patientName: string;
  title: string;
  subtitle: string;
  timestamp: string;
  badgeLabel: string;
  badgeTone: 'primary' | 'success' | 'warning' | 'neutral';
}

function getLocalTodayDateStr(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Checks whether an active reminder is scheduled for today based on startDate,
 * endDate, repeatType, and daysOfWeek (1=Sun..7=Sat matching Android Calendar).
 */
export function isReminderScheduledToday(
  reminder: MedicineReminder,
  now = new Date()
): boolean {
  if (reminder.status !== 'active') return false;
  const todayStr = getLocalTodayDateStr(now);
  if (reminder.startDate && reminder.startDate > todayStr) return false;
  if (reminder.endDate && reminder.endDate < todayStr) return false;

  const jsDay = now.getDay(); // 0=Sun..6=Sat
  const calendarDay = jsDay + 1; // 1=Sun..7=Sat

  switch (reminder.repeatType) {
    case 'weekdays':
      return calendarDay >= 2 && calendarDay <= 6;
    case 'custom_days':
      return (
        !reminder.daysOfWeek ||
        reminder.daysOfWeek.length === 0 ||
        reminder.daysOfWeek.includes(calendarDay)
      );
    case 'once':
      return reminder.startDate === todayStr;
    default:
      return true;
  }
}

function resolveTodayStatusForReminder(
  reminder: MedicineReminder,
  patientLogs: AdherenceLog[],
  todayStr: string
): { status: TodayReminderStatus; lastActionTime?: string } {
  const todaysMatching = patientLogs.filter(
    (log) =>
      log.reminderId === reminder.id &&
      log.patientId === reminder.patientId &&
      getLocalTodayDateStr(new Date(log.actionTime)) === todayStr
  );

  if (todaysMatching.length === 0) {
    return { status: 'pending' };
  }

  // Logs are sorted newest-first; take the most recent action today
  const latest = todaysMatching[0];
  return {
    status: latest.action,
    lastActionTime: latest.actionTime,
  };
}

export function buildTodayFamilyReminders(
  patients: PatientProfile[],
  reminders: MedicineReminder[],
  adherenceLogs: AdherenceLog[],
  now = new Date()
): TodayFamilyReminderItem[] {
  const todayStr = getLocalTodayDateStr(now);
  const items: TodayFamilyReminderItem[] = [];

  for (const patient of patients) {
    const patientReminders = getRemindersForPatient(reminders, patient.id);
    const patientLogs = getAdherenceForPatient(adherenceLogs, patient.id);

    for (const rem of patientReminders) {
      if (!isReminderScheduledToday(rem, now)) continue;
      const { status, lastActionTime } = resolveTodayStatusForReminder(
        rem,
        patientLogs,
        todayStr
      );
      items.push({
        reminder: rem,
        patient,
        status,
        lastActionTime,
      });
    }
  }

  return items.sort((a, b) =>
    a.reminder.timeHHmm.localeCompare(b.reminder.timeHHmm)
  );
}

export function summarizeDailyAdherence(
  todayItems: TodayFamilyReminderItem[]
): DailyAdherenceSummary {
  const summary: DailyAdherenceSummary = {
    total: todayItems.length,
    taken: 0,
    pending: 0,
    skipped: 0,
    snoozed: 0,
  };
  for (const item of todayItems) {
    summary[item.status] += 1;
  }
  return summary;
}

export function buildPatientDashboardSummaries(
  patients: PatientProfile[],
  defaultPatientId: string,
  documents: PrescriptionDocument[],
  medicineHistory: MedicineHistoryRecord[],
  reminders: MedicineReminder[],
  todayItems: TodayFamilyReminderItem[]
): PatientDashboardSummary[] {
  return patients.map((patient) => {
    const rx = getPrescriptionsForPatient(
      documents,
      patient.id,
      defaultPatientId
    );
    const timeline = getMedicineTimelineForPatient(medicineHistory, patient.id);
    const activeMeds = timeline.filter((m) => m.status === 'active');
    const patientReminders = getRemindersForPatient(reminders, patient.id).filter(
      (r) => r.status === 'active'
    );
    const patientToday = todayItems.filter(
      (t) => t.patient.id === patient.id
    );
    const todayTaken = patientToday.filter((t) => t.status === 'taken').length;

    return {
      patient,
      relationshipLabel: formatRelationshipLabel(
        patient.relationship,
        patient.customRelationship
      ),
      activeMedicinesCount: activeMeds.length,
      upcomingRemindersCount: patientReminders.length,
      prescriptionCount: rx.length,
      historyCount: timeline.length,
      todayTakenCount: todayTaken,
      todayTotalCount: patientToday.length,
      latestMedicine: timeline[0],
    };
  });
}

function adherenceBadgeTone(action: AdherenceAction) {
  switch (action) {
    case 'taken':
      return 'success' as const;
    case 'skipped':
      return 'warning' as const;
    case 'snoozed':
      return 'primary' as const;
  }
}

export function buildFamilyActivityTimeline(
  patients: PatientProfile[],
  defaultPatientId: string,
  documents: PrescriptionDocument[],
  medicineHistory: MedicineHistoryRecord[],
  adherenceLogs: AdherenceLog[],
  limit = 12
): FamilyActivityItem[] {
  const patientMap = new Map(patients.map((p) => [p.id, p]));
  const activities: FamilyActivityItem[] = [];

  for (const doc of documents) {
    const ownerId = doc.patientId ?? defaultPatientId;
    const patient = patientMap.get(ownerId);
    if (!patient) continue;
    activities.push({
      id: `act-rx-${doc.id}`,
      kind: 'prescription',
      patientId: patient.id,
      patientName: patient.name,
      title: `${patient.name} • ${doc.title}`,
      subtitle: `${doc.medicines.length} medicine(s) scanned${
        doc.doctorName ? ` • ${doc.doctorName}` : ''
      }`,
      timestamp: doc.createdAt,
      badgeLabel: 'Prescription',
      badgeTone: 'primary',
    });
  }

  for (const rec of medicineHistory) {
    const patient = patientMap.get(rec.patientId);
    if (!patient) continue;
    activities.push({
      id: `act-hist-${rec.id}`,
      kind: 'medicine_history',
      patientId: patient.id,
      patientName: patient.name,
      title: `${patient.name} • ${rec.medicineName}${
        rec.strength ? ` ${rec.strength}` : ''
      }`,
      subtitle: `Timeline (${rec.startDate}) • ${rec.status}`,
      timestamp: rec.updatedAt || rec.createdAt,
      badgeLabel: 'History',
      badgeTone: 'neutral',
    });
  }

  for (const log of adherenceLogs) {
    const patient = patientMap.get(log.patientId);
    if (!patient) continue;
    activities.push({
      id: `act-adh-${log.id}`,
      kind: 'adherence',
      patientId: patient.id,
      patientName: patient.name,
      title: `${patient.name} • ${log.medicineName}`,
      subtitle: `Marked ${log.action} at ${new Date(
        log.actionTime
      ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      timestamp: log.actionTime,
      badgeLabel: log.action.toUpperCase(),
      badgeTone: adherenceBadgeTone(log.action),
    });
  }

  return activities
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, limit);
}
