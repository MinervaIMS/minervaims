import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Trash2, Download, Search, UserCheck, AlertTriangle, Loader2, ScanLine, CloudOff, Video, Printer } from 'lucide-react';
import CheckinScanner from '@/components/admin/attendance/CheckinScanner';
import { TeamsImportDialog } from '@/components/admin/attendance/TeamsImportDialog';
import { LinkMemberDialog, type LinkResult } from '@/components/admin/attendance/LinkMemberDialog';
import { SamePersonPrompt } from '@/components/admin/attendance/SamePerson';
import { CompanyVisitSelection, CompanyVisitSelectionNote } from '@/components/admin/events/CompanyVisitSelection';
import { isSelectionVisit, canSelectParticipants } from '@/lib/company-visits-api';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useAccess } from '@/hooks/useAccess';
import { downloadCSV } from '@/lib/download-utils';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { WorkspaceLoader } from '@/components/admin/WorkspaceLoader';
import { ColumnFilter } from '@/components/admin/ColumnFilter';
import { ClearFilters } from '@/components/shared/ClearFilters';
import { FilterSheet, type FilterGroup } from '@/components/admin/kit/Filters';
import { MoreMenu } from '@/components/admin/kit/MoreMenu';
import { useConfirm } from '@/components/admin/kit/ConfirmDialog';
import { HelpDot } from '@/components/admin/help/HelpSystem';
import { divisionLabels } from '@/lib/roles';
import { formatEventWhen, formatStamp, formatTime, nearestEvent } from '@/lib/event-time';
import { requestCamera } from '@/lib/camera';
import { flushQueue, queuedScans } from '@/lib/checkin-queue';
import {
  listEvents, listRegistrationsFull, markAttended, addExternalAttendee, removeRegistration, attendanceWindow,
  listAttendanceMembers, addMemberAttendee, admitWaitlistParticipant, downloadDoorListPdf, type AttendanceMember,
  isRecognisedMember, MEMBER_MATCH_LABELS, MEMBER_MATCH_NOTE,
  guestCandidates, linkRegistrationPerson, knownPersonLine, type KnownPerson,
  type EventRow, type WaitlistEntry, type EventRegistration, type MemberMatch, type DoorStatus,
} from '@/lib/events-api';

// =====================================================================
// ATTENDANCE: A DOOR LIST, AND IT IS USED AT A DOOR.
// ---------------------------------------------------------------------
// Two things were wrong with this page, and both came from the same
// assumption: that it would be read at a desk, afterwards.
//
// IT IS NOT. It is read standing up, with a queue in front of you, and
// the questions are "is this person on the list" and "are they one of
// ours". So the list can now be SEARCHED and FILTERED instead of scanned,
// and below the desktop breakpoint it stops being a table with five
// columns and becomes a list of rows you can hit with a thumb. The page
// is also the single exception to the workspace's read-only-on-mobile
// rule, because there is no desktop at a door: see lib/mobile-policy.ts.
//
// AND "ONE OF OURS" IS NO LONGER THE SAME QUESTION AS "WAS SIGNED IN".
// The public form takes a name and an address and asks for no account,
// which is the point of a public event; a member who used it was stored
// as an external guest. The endpoint now checks the register of members
// and says how it knows - see _shared/member-match.ts - and this page
// draws the difference, because an address identifies one person and a
// name is a good guess.
//
// AN ONLINE EVENT HAS NO DOOR, so its list is taken from the meeting:
// "Attendance from Teams" reads the attendance report Teams gives the
// organiser and records who joined, after the list has been checked
// (see attendance/TeamsImportDialog.tsx).
// =====================================================================

/** The three questions a door list is filtered by. */
const ATTENDED_OPTIONS = [
  { value: 'yes', label: 'Attended' },
  { value: 'no', label: 'Not yet' },
];
const TYPE_OPTIONS = [
  { value: 'member', label: 'Member' },
  { value: 'guest', label: 'Guest' },
];
const MATCH_OPTIONS: { value: MemberMatch | 'ambiguous'; label: string }[] = [
  { value: 'account', label: MEMBER_MATCH_LABELS.account },
  { value: 'email', label: MEMBER_MATCH_LABELS.email },
  { value: 'name', label: MEMBER_MATCH_LABELS.name },
  { value: 'manual', label: MEMBER_MATCH_LABELS.manual },
  { value: 'ambiguous', label: 'Needs linking' },
  { value: 'none', label: MEMBER_MATCH_LABELS.none },
];

/** How a registration was recognised, defaulting for a row with no answer. */
function matchOf(r: EventRegistration): MemberMatch {
  if (r.member_match) return r.member_match;
  // A row written before any of this existed, or one that did not come
  // through the endpoint: `is_member` is the only thing known about it.
  return r.is_member ? 'account' : 'none';
}

/** The time a ticket was scanned, on the association's clock: "6:42 pm CEST". */
const scannedAt = (iso: string) => formatTime(iso);

export default function EventAttendance() {
  const { session, user, roles } = useAuth();
  const access = useAccess();
  const [admitting, setAdmitting] = useState<string | null>(null);
  const admittingRef = useRef(false);
  const { toast } = useToast();
  const [events, setEvents] = useState<EventRow[]>([]);
  const [eventId, setEventId] = useState<string>('');
  const [regs, setRegs] = useState<EventRegistration[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingRegs, setLoadingRegs] = useState(false);
  const [ext, setExt] = useState({ name: '', surname: '', email: '' });
  // The rows whose tick is on its way to the server. One set, not one row:
  // at a door people are ticked faster than the server answers, and a
  // second tick used to be ignored while the first was still travelling.
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set());
  const [addOpen, setAddOpen] = useState(false);
  // A guest being added: one request per press of the button.
  const [addingGuest, setAddingGuest] = useState(false);
  // WHO A WALK-IN MAY BE (Step 108): the alumnus or former member whose
  // name the guest form holds, and the organiser's answer to "Same
  // person?". A new name asks again.
  const [guestMatch, setGuestMatch] = useState<KnownPerson | null>(null);
  const [guestAnswer, setGuestAnswer] = useState<'yes' | 'no' | null>(null);
  // The guests on the list being answered, one request each.
  const [linkingPerson, setLinkingPerson] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  // An event with a limit of places: the limit and who is waiting, in order.
  const [capacity, setCapacity] = useState<number | null>(null);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  // Closed for everybody else, but this reader can still correct it
  // (President, Vice President): the endpoint says so.
  const [override, setOverride] = useState(false);
  // The registration being linked to a member ("Needs linking").
  const [linking, setLinking] = useState<EventRegistration | null>(null);
  const [cameraRequest, setCameraRequest] = useState<Promise<MediaStream> | null>(null);
  // The register of members, read once when the walk-in box is first opened.
  const [roster, setRoster] = useState<AttendanceMember[] | null>(null);
  const [memberQuery, setMemberQuery] = useState('');
  const [addingMember, setAddingMember] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [attendedFilter, setAttendedFilter] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState<string[]>([]);
  const [matchFilter, setMatchFilter] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      try {
        // An alumni call still to be confirmed has no day, so nothing to attend yet (Step 91).
        const evs = (await listEvents()).filter((e) => !e.date_tbc);
        setEvents(evs);
        // Open on the event happening now or coming up soonest, not on the
        // one furthest in the future (the list is newest first).
        const nearest = nearestEvent(evs);
        if (nearest) setEventId(nearest.id);
      } catch (e) { toast({ title: 'Failed to load events', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
      finally { setLoading(false); }
    })();
  }, [toast]);

  const loadRegs = async (id: string) => {
    if (!id) return;
    setLoadingRegs(true);
    try {
      const res = await listRegistrationsFull(session, id);
      setRegs(res.registrations);
      setCapacity(res.capacity);
      setWaitlist(res.waitlist);
      setOverride(res.override);
    }
    catch (e) { toast({ title: 'Failed to load attendees', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
    finally { setLoadingRegs(false); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (eventId) loadRegs(eventId); }, [eventId]);

  // ── several phones at one door ───────────────────────────────────────
  // While the scanner is open it reports who is in according to the
  // server (see CheckinScanner). A tick made on another phone is copied
  // into this list; a row this list has never seen (a walk-in added
  // elsewhere) or one removed elsewhere reloads the list quietly.
  const regsRef = useRef(regs);
  regsRef.current = regs;
  const reloadingRef = useRef(false);
  const eventIdRef = useRef(eventId);
  eventIdRef.current = eventId;
  const quietReload = useCallback(async (id: string) => {
    if (reloadingRef.current) return;
    reloadingRef.current = true;
    try {
      const res = await listRegistrationsFull(session, id);
      // Another event chosen meanwhile: this list is not the one on screen.
      if (eventIdRef.current !== id) return;
      setRegs(res.registrations);
      setCapacity(res.capacity);
      setWaitlist(res.waitlist);
      setOverride(res.override);
    } catch { /* the next report tries again */ }
    finally { reloadingRef.current = false; }
  }, [session]);
  const applyStatus = useCallback((status: DoorStatus) => {
    const local = regsRef.current;
    const byId = new Map(status.rows.map((r) => [r.id, r]));
    if (status.rows.some((r) => !local.some((x) => x.id === r.id)) || local.some((x) => !byId.has(x.id))) {
      if (eventId) quietReload(eventId);
      return;
    }
    if (!local.some((x) => { const r = byId.get(x.id)!; return r.attended !== !!x.attended || (r.checked_in_at ?? null) !== (x.checked_in_at ?? null); })) return;
    setRegs((p) => p.map((x) => {
      const r = byId.get(x.id);
      return r ? { ...x, attended: r.attended, checked_in_at: r.checked_in_at } : x;
    }));
  }, [eventId, quietReload]);

  // ── tickets scanned without signal ───────────────────────────────────
  // Kept on this phone (src/lib/checkin-queue.ts) and sent by the scanner
  // when the connection returns. If the scanner was closed first, the page
  // sends them: on opening the event, when the phone comes back online,
  // or from "Send now".
  const [savedScans, setSavedScans] = useState(0);
  const [sendingSaved, setSendingSaved] = useState(false);
  const sendSaved = useCallback(async (id: string, quiet = false) => {
    if (!id || !queuedScans(id).length) { setSavedScans(0); return; }
    setSendingSaved(true);
    try {
      const rep = await flushQueue(session, id);
      const done = [...rep.checkedIn, ...rep.already];
      if (done.length) {
        const at = new Map(done.map((x) => [x.id, x.at]));
        setRegs((p) => p.map((x) => (at.has(x.id) ? { ...x, attended: true, checked_in_at: at.get(x.id) ?? x.checked_in_at } : x)));
      }
      const sent = done.length + rep.problems.length;
      if (sent) {
        toast({
          title: `${sent === 1 ? '1 saved ticket' : `${sent} saved tickets`} sent`,
          description: [
            rep.checkedIn.length ? `${rep.checkedIn.length} checked in` : '',
            rep.already.length ? `${rep.already.length} already in` : '',
            ...rep.problems,
          ].filter(Boolean).join('. '),
          variant: rep.problems.length ? 'destructive' : undefined,
        });
      } else if (!quiet && rep.left) {
        toast({ title: 'Still no connection', description: 'The tickets stay saved on this phone. Try again when you have signal.' });
      }
    } finally {
      setSavedScans(queuedScans(id).length);
      setSendingSaved(false);
    }
  }, [session, toast]);
  useEffect(() => {
    if (!eventId || scanOpen) return;
    setSavedScans(queuedScans(eventId).length);
    if (queuedScans(eventId).length && navigator.onLine !== false) sendSaved(eventId, true);
    const onOnline = () => sendSaved(eventId, true);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [eventId, scanOpen, sendSaved]);

  // The event picker: today and what is coming up, soonest first, then the past.
  const eventGroups = useMemo(() => {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Rome' });
    const dayOf = (e: EventRow) => (e.start_at ? new Date(e.start_at).toLocaleDateString('en-CA', { timeZone: 'Europe/Rome' }) : (e.date || '').slice(0, 10));
    const upcoming = events.filter((e) => dayOf(e) >= today).sort((a, b) => (a.start_at || a.date).localeCompare(b.start_at || b.date));
    const past = events.filter((e) => dayOf(e) < today);
    return { upcoming, past };
  }, [events]);

  // ── searching and filtering ──────────────────────────────────────────
  // THE SEARCH READS THE MEMBER'S NAME TOO, not only what they typed. A
  // person who registered as "M. Rossi" and was recognised as Mario Rossi
  // has to be findable by the name you know them by, which is the one on
  // the register rather than the one in the box.
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return regs
      .filter((r) => !q
        || (r.name || '').toLowerCase().includes(q)
        || (r.email || '').toLowerCase().includes(q)
        || (r.member_name || '').toLowerCase().includes(q)
        || (r.affiliation || '').toLowerCase().includes(q)
        || (r.programme || '').toLowerCase().includes(q))
      .filter((r) => attendedFilter.length === 0 || attendedFilter.includes(r.attended ? 'yes' : 'no'))
      .filter((r) => typeFilter.length === 0 || typeFilter.includes(isRecognisedMember(r) ? 'member' : 'guest'))
      .filter((r) => matchFilter.length === 0
        || matchFilter.includes(matchOf(r))
        || (r.member_ambiguous ? matchFilter.includes('ambiguous') : false));
  }, [regs, search, attendedFilter, typeFilter, matchFilter]);

  const activeFilterCount = (attendedFilter.length > 0 ? 1 : 0) + (typeFilter.length > 0 ? 1 : 0)
    + (matchFilter.length > 0 ? 1 : 0) + (search.trim() ? 1 : 0);
  const filterGroups: FilterGroup[] = [
    { key: 'attended', label: 'Attendance', options: ATTENDED_OPTIONS, selected: attendedFilter, onChange: setAttendedFilter },
    { key: 'type', label: 'Type', options: TYPE_OPTIONS, selected: typeFilter, onChange: setTypeFilter },
    { key: 'match', label: 'Recognised', options: MATCH_OPTIONS, selected: matchFilter, onChange: setMatchFilter },
  ];
  const clearAllFilters = () => {
    setAttendedFilter([]); setTypeFilter([]); setMatchFilter([]); setSearch('');
  };

  // Counts describe the WHOLE event, not the filtered view: a door list
  // narrowed to one division must not make the room look empty.
  const counts = useMemo(() => ({
    total: regs.length,
    attended: regs.filter((r) => r.attended).length,
    members: regs.filter((r) => isRecognisedMember(r)).length,
    guests: regs.filter((r) => !isRecognisedMember(r)).length,
    ambiguous: regs.filter((r) => r.member_ambiguous).length,
  }), [regs]);

  // =================================================================
  // AT THE END OF THE EVENT'S SEMESTER THE LIST IS THE RECORD (never
  // sooner than two weeks after it). Ticking, adding a walk-in, removing
  // somebody and linking a member all stop, here and on the server (which
  // is what actually refuses them). The list stays readable, searchable
  // and exportable. The President and the Vice President can still
  // correct it (`override`), and every change they make is recorded in
  // Activity tracking.
  // =================================================================
  const currentEvent = events.find((e) => e.id === eventId) ?? null;
  // A company visit that selects its participants (Step 93B): its selection
  // comes first, for the President and the Vice President; the door list
  // below holds the people invited.
  const selecting = isSelectionVisit(currentEvent);
  const selector = canSelectParticipants(user?.email, roles);
  const window_ = attendanceWindow(currentEvent?.date);
  const closedForAll = !!currentEvent && !window_.open;
  const listClosed = closedForAll && !override;
  const closesLabel = window_.closesOn
    ? new Date(`${window_.closesOn}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    : '';

  // A tick in flight, by row, read synchronously so two taps on the same row
  // in one moment send one request, while taps on other rows all go through.
  const pendingRef = useRef<Set<string>>(new Set());
  const toggle = async (r: EventRegistration) => {
    if (pendingRef.current.has(r.id) || listClosed) return;
    const next = !r.attended;
    pendingRef.current.add(r.id);
    setPending(new Set(pendingRef.current));
    // Optimistic: at a door the tick has to answer immediately, and the
    // only thing at stake if it fails is one checkbox, put back.
    setRegs((p) => p.map((x) => (x.id === r.id ? { ...x, attended: next } : x)));
    try { await markAttended(session, r.id, next); }
    catch (e) {
      setRegs((p) => p.map((x) => (x.id === r.id ? { ...x, attended: !next } : x)));
      toast({ title: `Could not update ${r.name}`, description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    } finally {
      pendingRef.current.delete(r.id);
      setPending(new Set(pendingRef.current));
    }
  };

  // =====================================================================
  // A MEMBER WHO TURNED UP IS FOUND ON THE REGISTER, NOT TYPED IN.
  // ---------------------------------------------------------------------
  // Typing a member's name into the guest form filed them as a guest and
  // put their address on the newsletter. The box now searches the register
  // first; picking somebody adds them as a member, with their account and
  // their address, already marked present. If they were on the list they
  // are simply ticked. The guest form stays underneath for everybody else.
  // =====================================================================
  const openAdd = () => {
    setAddOpen(true);
    if (roster === null) {
      listAttendanceMembers(session)
        .then(setRoster)
        .catch((e) => {
          setRoster([]);
          toast({ title: 'Could not load the members', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
        });
    }
  };
  const closeAdd = () => { setAddOpen(false); setExt({ name: '', surname: '', email: '' }); setMemberQuery(''); setGuestMatch(null); setGuestAnswer(null); };

  // The name typed for a guest, looked up among the people we know once
  // the typing pauses; the answer is asked again for a different name.
  const guestFullName = `${ext.name} ${ext.surname}`.replace(/\s+/g, ' ').trim();
  useEffect(() => {
    setGuestMatch(null);
    setGuestAnswer(null);
    if (!addOpen || !ext.name.trim() || !ext.surname.trim() || guestFullName.length < 5) return;
    let live = true;
    const t = window.setTimeout(() => {
      guestCandidates(session, guestFullName)
        .then((c) => { if (live) setGuestMatch(c.find((x) => x.exact) ?? c[0] ?? null); })
        .catch(() => undefined);
    }, 450);
    return () => { live = false; window.clearTimeout(t); };
  }, [addOpen, guestFullName, ext.name, ext.surname, session]);

  // "Same person?" for a guest already on the list.
  const answerPerson = async (r: EventRegistration, person: KnownPerson, yes: boolean) => {
    setLinkingPerson(r.id);
    try {
      const res = await linkRegistrationPerson(session, r.id, yes ? person.id : null);
      setRegs((p) => p.map((x) => (x.id === r.id
        ? { ...x, person: yes ? (res.person ?? person) : null, person_link: yes ? 'confirmed' : 'none', person_suggestion: yes ? x.person_suggestion : null }
        : x)));
      toast({ title: yes ? `${r.name} is ${person.name}` : `${r.name} kept as a guest`, description: yes ? knownPersonLine(person) : undefined });
    } catch (e) {
      toast({ title: 'Not saved', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    } finally { setLinkingPerson(null); }
  };

  const fold = (s: string | null | undefined) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const memberMatches = useMemo(() => {
    const q = fold(memberQuery);
    if (!roster || q.length < 2) return [];
    const words = q.split(/\s+/).filter(Boolean);
    return roster.filter((m) => {
      const hay = fold(`${m.first_name} ${m.surname} ${m.email}`);
      return words.every((w) => hay.includes(w));
    }).slice(0, 8);
  }, [roster, memberQuery]);

  // Who among the matches is already on this event's list, and ticked.
  const listedAs = (m: AttendanceMember): EventRegistration | undefined => {
    const email = fold(m.email);
    const name = fold(`${m.first_name} ${m.surname}`);
    return regs.find((r) => (email && fold(r.email) === email) || (!!r.member_name && fold(r.member_name) === name));
  };

  const addMember = async (m: AttendanceMember) => {
    setAddingMember(m.id);
    try {
      const res = await addMemberAttendee(session, eventId, m.id);
      toast({ title: res.already_listed ? `${res.name} marked as present` : `${res.name} added and marked as present` });
      setMemberQuery('');
      await loadRegs(eventId);
    } catch (e) {
      toast({ title: 'Could not add', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    } finally { setAddingMember(null); }
  };

  // One request per press: a second press while the first is on its way
  // (a double tap at a door) used to add the same guest twice.
  const addingGuestRef = useRef(false);
  const addExt = async () => {
    if (addingGuestRef.current) return;
    if (!ext.name.trim()) { toast({ title: 'Name is required', variant: 'destructive' }); return; }
    addingGuestRef.current = true;
    setAddingGuest(true);
    try {
      const res = await addExternalAttendee(session, eventId, ext.name.trim(), ext.surname.trim(), ext.email.trim(), true,
        guestMatch && guestAnswer === 'yes' ? guestMatch.id : null);
      // Somebody already on the list with that address is ticked, not added twice.
      if (res?.already_listed) toast({ title: `${res.name || 'This guest'} was already on the list`, description: 'Marked as present.' });
      setExt({ name: '', surname: '', email: '' });
      setGuestMatch(null); setGuestAnswer(null);
      setAddOpen(false);
      await loadRegs(eventId);
    }
    catch (e) { toast({ title: 'Could not add', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
    finally { addingGuestRef.current = false; setAddingGuest(false); }
  };

  // REMOVING SOMEBODY IS ASKED FIRST (Step 98). It was one press of a red
  // bin, at a door, on a phone, beside the tick that is pressed a hundred
  // times an evening, and it frees the place for the waiting list at once.
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirm();
  const askAdmit = async (w: WaitlistEntry) => {
    if (admittingRef.current) return;
    admittingRef.current = true;
    try {
      const ok = await confirmAction({
        title: `Admit ${w.name} now?`,
        body: 'They will skip the waiting list, even if the event is full, and receive a confirmation email with their ticket. They will not be marked as attended.',
        action: 'Admit now', cancel: 'Keep waiting',
      });
      if (!ok) return;
      setAdmitting(w.id);
      await admitWaitlistParticipant(session, eventId, w.id);
      await loadRegs(eventId);
      toast({ title: `${w.name} is registered` });
    } catch (e) {
      toast({ title: 'Could not admit participant', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    } finally { admittingRef.current = false; setAdmitting(null); }
  };
  const askRemove = async (r: { id: string; name: string }) => {
    const ok = await confirmAction({
      title: `Remove ${r.name} from this event?`,
      body: (
        <p>
          Their registration is deleted.
          {waitlist.length > 0 && ' The first person on the waiting list takes the place and is emailed their ticket.'}
        </p>
      ),
      action: 'Remove',
    });
    if (ok) await remove(r.id);
  };
  const remove = async (id: string) => {
    try {
      await removeRegistration(session, id);
      setRegs((p) => p.filter((x) => x.id !== id));
      // A freed place goes to the first person waiting: read the list again.
      if (waitlist.length) loadRegs(eventId);
    }
    catch (e) { toast({ title: 'Could not remove', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
  };

  // THE DOOR LIST TO PRINT (Step 106D). The paper copy in case the
  // connection, the server or the phones fail: made by the server from the
  // whole list (never the filtered view), alphabetical by surname, with a
  // box to tick, and saved to print before the doors open.
  const [printingList, setPrintingList] = useState(false);
  const printDoorList = async () => {
    if (!eventId || printingList) return;
    setPrintingList(true);
    try { await downloadDoorListPdf(session, eventId); }
    catch (e) { toast({ title: 'Could not prepare the door list', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
    finally { setPrintingList(false); }
  };

  // The export follows what is on screen, so a filtered list exports as
  // the list you were looking at, and carries how each person was known.
  const exportCsv = () => {
    downloadCSV(
      rows.map((r) => ({
        name: r.name,
        email: r.email ?? '',
        type: isRecognisedMember(r) ? 'Member' : r.person ? (r.person.alumnus ? 'Alumnus' : 'Former member') : 'Guest',
        recognised: r.member_ambiguous ? 'Needs linking' : MEMBER_MATCH_LABELS[matchOf(r)],
        member: r.member_name ?? r.person?.name ?? '',
        division: r.member_division ? divisionLabels[r.member_division] : '',
        attended: r.attended ? 'Yes' : 'No',
      })),
      [
        { key: 'name', header: 'Name' }, { key: 'email', header: 'Email' },
        { key: 'type', header: 'Type' }, { key: 'recognised', header: 'Recognised' },
        { key: 'member', header: 'Member on file' }, { key: 'division', header: 'Division' },
        { key: 'attended', header: 'Attended' },
      ],
      'attendance.csv',
    );
  };

  if (loading) return <div><WorkspacePageHeader title="Attendance" description="Track who registered and who attended." /><WorkspaceLoader /></div>;

  return (
    <div>
      <WorkspacePageHeader title="Attendance" description="Who registered for an event, and who came." />

      <div className="mb-4 flex flex-col sm:flex-row gap-3 sm:items-center font-body">
        <div className="flex-1 min-w-0">
          {/* Standard filter format: no label above the field. */}
          <Select value={eventId} onValueChange={setEventId}>
            <SelectTrigger aria-label="Event" className="font-body h-11 lg:h-10"><SelectValue placeholder="Select an event…" /></SelectTrigger>
            {/* Coming up first (soonest at the top), then the past (most
                recent first): the event wanted is nearly always near the top. */}
            <SelectContent>
              {eventGroups.upcoming.length > 0 && (
                <SelectGroup>
                  <SelectLabel>Today and coming up</SelectLabel>
                  {eventGroups.upcoming.map((e) => <SelectItem key={e.id} value={e.id}>{e.title} - {formatEventWhen(e, { weekday: false, month: 'short' })}</SelectItem>)}
                </SelectGroup>
              )}
              {eventGroups.past.length > 0 && (
                <SelectGroup>
                  <SelectLabel>Past</SelectLabel>
                  {eventGroups.past.map((e) => <SelectItem key={e.id} value={e.id}>{e.title} - {formatEventWhen(e, { weekday: false, month: 'short' })}</SelectItem>)}
                </SelectGroup>
              )}
            </SelectContent>
          </Select>
        </div>
        {/* The two downloads side by side, also on a phone. */}
        <div className="flex gap-2 shrink-0">
          <Button data-ro variant="outline" className="font-body flex-1 sm:flex-none h-11 lg:h-10" disabled={rows.length === 0} onClick={exportCsv}>
            <Download className="h-4 w-4 mr-2" />CSV
          </Button>
          {/* The door list to print (Step 106D): the whole list, whatever the
              filters, alphabetical by surname, with a box to tick. */}
          <Button
            data-ro
            variant="outline"
            className="font-body flex-1 sm:flex-none h-11 lg:h-10"
            disabled={!eventId || printingList}
            onClick={printDoorList}
            title="The door list to print: everybody registered, alphabetical by surname, with a box to tick"
            aria-label="Download the door list to print (PDF)"
          >
            {printingList ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Printer className="h-4 w-4 mr-2" />}PDF
          </Button>
        </div>
      </div>

      {selecting && currentEvent && (selector
        ? <CompanyVisitSelection key={currentEvent.id} eventId={currentEvent.id} title={currentEvent.title} onChanged={() => loadRegs(currentEvent.id)} />
        : <CompanyVisitSelectionNote closesAt={currentEvent.interest_closes_at} />)}
      {selecting && (
        <h3 className="font-serif text-lg text-accent mb-2">Door list <span className="font-body text-sm text-muted-foreground">(the people invited)</span></h3>
      )}

      {/* SEARCH FIRST, because at a door you are looking for one person and
          you know their name. Full width on a phone, where it is the only
          control that matters. */}
      <div className="relative mb-3 font-body">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" aria-hidden />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, email, programme…"
          className="pl-9 h-11 lg:h-10"
          autoComplete="off"
          aria-label="Search the people registered"
        />
      </div>

      {/* The three filters: funnels on a computer, one Filters button with
          a sheet on a phone, where a 20 px funnel cannot be hit (Step 98). */}
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 font-body">
        <div className="hidden lg:contents">
          <ColumnFilter label="Attendance" options={ATTENDED_OPTIONS} selected={attendedFilter} onChange={setAttendedFilter} />
          <ColumnFilter label="Type" options={TYPE_OPTIONS} selected={typeFilter} onChange={setTypeFilter} />
          <ColumnFilter label="Recognised" options={MATCH_OPTIONS} selected={matchFilter} onChange={setMatchFilter} />
        </div>
        <FilterSheet groups={filterGroups} shown={rows.length} noun={{ one: 'person', many: 'people' }} onClearAll={clearAllFilters} />
        <HelpDot page="events-attendance" topic="recognising-members" />
      </div>
      <ClearFilters count={activeFilterCount} onClear={clearAllFilters} size="sm" className="mb-3" />

      <p className="font-body text-sm text-muted-foreground mb-2">
        {counts.attended}/{counts.total} attended · {counts.members} {counts.members === 1 ? 'member' : 'members'} · {counts.guests} {counts.guests === 1 ? 'guest' : 'guests'}
        {capacity !== null && <> · {counts.total} of {capacity} places taken{waitlist.length ? `, ${waitlist.length} waiting` : ''}</>}
        {activeFilterCount > 0 && <> · showing {rows.length}</>}
      </p>

      {counts.ambiguous > 0 && (
        /* THE ONE CASE A PERSON HAS TO SETTLE. Two members with the same
           name means the register cannot say which of them registered, and
           guessing would credit attendance to the wrong person. */
        <p className="font-body text-xs text-amber-700 mb-4 inline-flex items-start gap-1.5">
          <AlertTriangle className="h-3.5 w-3.5 mt-px shrink-0" aria-hidden />
          <span>
            {counts.ambiguous === 1 ? 'One registration matches' : `${counts.ambiguous} registrations match`} more than one
            member by name, so {counts.ambiguous === 1 ? 'it is' : 'they are'} counted for nobody.
            {listClosed
              ? <> The list is closed: the President or the Vice President can still choose the member.</>
              : <> Press <strong>Needs linking</strong> on {counts.ambiguous === 1 ? 'it' : 'each'} to choose the member.</>}
          </span>
        </p>
      )}

      {/* ==============================================================
          THE WALK-IN FORM IS FOLDED AWAY UNTIL IT IS WANTED.
          Three text fields and a button stood permanently between the
          counts and the list. On a phone that is most of the screen, so
          the door list - the thing the page is for - started below the
          fold, and the first thing a person does at a door is look
          somebody up rather than add them. It is one press away, and the
          press is a big one. */}
      {listClosed ? (
        <div className="mb-5 border border-separator bg-muted/40 px-3 py-2.5 font-body text-sm text-muted-foreground" role="status">
          Attendance for this event closed on <span className="text-foreground">{closesLabel}</span>, at the end of its
          semester. The list below is the record of who attended; it can still be searched and exported. The President or
          the Vice President can still correct it.
        </div>
      ) : closedForAll ? (
        <div className="mb-5 border border-amber-600/40 bg-amber-50 px-3 py-2.5 font-body text-sm text-amber-900" role="status">
          Attendance for this event closed on <span className="font-medium">{closesLabel}</span> for everybody else. As
          President or Vice President you can still correct it; every change is recorded in Activity tracking.
        </div>
      ) : currentEvent && window_.closesOn ? (
        <p className="mb-2 font-body text-xs text-muted-foreground flex items-center gap-1.5">
          Editable until {closesLabel}.
          <HelpDot page="events-attendance" topic="week" />
        </p>
      ) : null}
      {!listClosed && (
      <div className="mb-5 font-body">
        {addOpen ? (
          <div className="border border-separator p-3 space-y-2">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Somebody who turned up</div>
            <div className="text-sm text-foreground">A member</div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9 h-11 lg:h-10"
                placeholder={roster === null ? 'Loading the members…' : 'Search the members by name or email'}
                value={memberQuery}
                onChange={(e) => setMemberQuery(e.target.value)}
                autoComplete="off"
                aria-label="Search the members"
              />
            </div>
            {memberQuery.trim().length >= 2 && roster !== null && (
              memberMatches.length === 0 ? (
                <p className="text-xs text-muted-foreground">No member matches. If they are not a member, add them as a guest below.</p>
              ) : (
                <ul className="border border-separator divide-y divide-separator" aria-label="Matching members">
                  {memberMatches.map((m) => {
                    const listed = listedAs(m);
                    const present = !!listed?.attended;
                    return (
                      <li key={m.id} className="flex items-center gap-3 px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm text-foreground truncate">{m.first_name} {m.surname}</div>
                          <div className="text-xs text-muted-foreground truncate">
                            {[m.division && m.division !== 'none' ? divisionLabels[m.division] : null, m.email].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                        {present ? (
                          <span className="text-xs text-emerald-700 inline-flex items-center gap-1"><UserCheck className="h-3.5 w-3.5" />Present</span>
                        ) : (
                          <Button size="sm" variant="outline" className="h-11 lg:h-9" disabled={!eventId || addingMember === m.id} onClick={() => addMember(m)}>
                            {addingMember === m.id ? <Loader2 className="h-4 w-4 animate-spin" /> : listed ? 'Mark present' : 'Add as present'}
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )
            )}
            <div className="pt-2 text-sm text-foreground">A guest who is not a member</div>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1.4fr] gap-2">
              <Input className="h-11 lg:h-10" placeholder="Name" value={ext.name} onChange={(e) => setExt({ ...ext, name: e.target.value })} autoComplete="off" />
              <Input className="h-11 lg:h-10" placeholder="Surname" value={ext.surname} onChange={(e) => setExt({ ...ext, surname: e.target.value })} autoComplete="off" />
              <Input className="h-11 lg:h-10" placeholder="Email (added to newsletter)" value={ext.email} onChange={(e) => setExt({ ...ext, email: e.target.value })} autoComplete="off" />
            </div>
            {guestMatch && (
              <SamePersonPrompt
                person={guestMatch}
                answered={guestAnswer}
                onYes={() => setGuestAnswer('yes')}
                onNo={() => setGuestAnswer('no')}
              />
            )}
            <div className="flex gap-2">
              <Button className="flex-1 sm:flex-none h-11 lg:h-10" onClick={addExt} disabled={!eventId || !ext.name.trim() || addingGuest}>
                {addingGuest ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plus className="h-4 w-4 mr-2" />}
                {guestMatch && guestAnswer === 'yes' ? `Add ${guestMatch.name} as present` : 'Add guest as present'}
              </Button>
              <Button data-ro variant="outline" className="h-11 lg:h-10" onClick={closeAdd}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          // SCAN FIRST, BY HAND ALWAYS. The scanner reads the ticket in a
          // registrant's email; the tick boxes below and the walk-in form
          // stay exactly as they were. An online event has no door.
          <div className="flex flex-col sm:flex-row gap-2">
            {currentEvent?.online && (
              <Button variant="solid" className="w-full sm:w-auto h-11 lg:h-10" disabled={!eventId} onClick={() => setImportOpen(true)}>
                <Video className="h-4 w-4 mr-2" />Attendance from Teams
              </Button>
            )}
            {!currentEvent?.online && (
              <Button
                variant="solid" className="w-full sm:w-auto h-11 lg:h-10" disabled={!eventId}
                // The camera is asked for here, in the tap itself: see src/lib/camera.ts.
                onClick={() => {
                  const req = requestCamera();
                  req.catch(() => undefined);
                  setCameraRequest(req);
                  setScanOpen(true);
                }}
              >
                <ScanLine className="h-4 w-4 mr-2" />Scan tickets
              </Button>
            )}
            <Button variant="outline" className="w-full sm:w-auto h-11 lg:h-10" disabled={!eventId} onClick={openAdd}>
              <Plus className="h-4 w-4 mr-2" />Add someone who turned up
            </Button>
            {!currentEvent?.online && <HelpDot page="events-attendance" topic="scan" />}
            {currentEvent?.online && <HelpDot page="events-attendance" topic="teams-report" />}
          </div>
        )}
      </div>
      )}

      {savedScans > 0 && !scanOpen && (
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center gap-2 border border-separator border-l-4 border-l-accent bg-accent/5 px-4 py-3 font-body text-sm" role="status">
          <CloudOff className="hidden sm:block h-4 w-4 shrink-0 text-accent" aria-hidden />
          <p className="flex-1 text-foreground">
            {savedScans === 1 ? '1 ticket scanned without signal is' : `${savedScans} tickets scanned without signal are`} saved on this phone.
            They are sent by themselves when the connection returns.
          </p>
          <Button variant="outline" size="sm" className="w-full sm:w-auto h-11 lg:h-9" disabled={sendingSaved} onClick={() => sendSaved(eventId)}>
            {sendingSaved ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}Send now
          </Button>
        </div>
      )}

      {loadingRegs ? <WorkspaceLoader /> : regs.length === 0 ? (
        <Card><CardContent className="py-12 text-center"><p className="font-body text-muted-foreground">{selecting ? 'Nobody has been invited yet. The people invited appear here once the decisions are sent.' : 'No registrations yet.'}</p></CardContent></Card>
      ) : rows.length === 0 ? (
        <Card><CardContent className="py-10 text-center">
          <p className="font-body text-muted-foreground">Nobody matches what you are looking for.</p>
        </CardContent></Card>
      ) : (
        <>
          {/* ============================================================
              ON A PHONE IT IS A LIST YOU CAN HIT WITH A THUMB.
              A five-column table on a 390px screen means scrolling
              sideways to reach the one control that matters, once per
              person, in front of a queue. Each person is one row: a large
              tick box, the name, and what is known about them underneath.
              ============================================================ */}
          <ul className="md:hidden border border-separator divide-y divide-separator font-body">
            {rows.map((r) => (
              <li key={r.id} className="flex items-start gap-3 p-3">
                <label className="flex items-center pt-0.5 cursor-pointer">
                  <Checkbox
                    checked={r.attended}
                    disabled={pending.has(r.id) || listClosed}
                    onCheckedChange={() => toggle(r)}
                    className="h-6 w-6"
                    aria-label={`${r.attended ? 'Mark as not attended' : 'Mark as attended'}: ${r.name}`}
                  />
                </label>
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-foreground break-words">
                    {r.name}
                    {r.attended && r.checked_in_at && <span className="ml-1.5 text-xs text-muted-foreground">scanned {scannedAt(r.checked_in_at)}</span>}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <MemberTag reg={r} onLink={listClosed ? undefined : () => setLinking(r)} />
                    {r.email && <span className="text-xs text-muted-foreground break-all">{r.email}</span>}
                  </div>
                  {!listClosed && !r.person && r.person_suggestion && (
                    <div className="mt-1.5">
                      <SamePersonPrompt compact person={r.person_suggestion} busy={linkingPerson === r.id}
                        onYes={() => answerPerson(r, r.person_suggestion!, true)} onNo={() => answerPerson(r, r.person_suggestion!, false)} />
                    </div>
                  )}
                </div>
                {!listClosed && (
                  <MoreMenu
                    label={`More actions for ${r.name}`}
                    title={r.name}
                    triggerClassName="shrink-0 border-transparent"
                    actions={[{ key: 'remove', label: 'Remove from this event', icon: Trash2, destructive: true, onSelect: () => askRemove(r) }]}
                  />
                )}
              </li>
            ))}
          </ul>

          <div className="hidden md:block max-w-full border border-separator overflow-x-auto">
            <table className="w-full text-left font-body text-sm">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-normal text-center">Attended</th>
                  <th className="px-3 py-2 font-normal">Name</th>
                  <th className="px-3 py-2 font-normal">Email</th>
                  <th className="px-3 py-2 font-normal">Type</th>
                  <th className="px-3 py-2 font-normal text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-separator">
                    <td className="px-3 py-2 text-center">
                      <Checkbox
                        checked={r.attended}
                        disabled={pending.has(r.id) || listClosed}
                        onCheckedChange={() => toggle(r)}
                        aria-label={`${r.attended ? 'Mark as not attended' : 'Mark as attended'}: ${r.name}`}
                      />
                    </td>
                    <td className="px-3 py-2 text-foreground">
                      {r.name}
                      {r.attended && r.checked_in_at && <span className="ml-1.5 text-xs text-muted-foreground">scanned {scannedAt(r.checked_in_at)}</span>}
                      {/* The name on the REGISTER, when it differs from what
                          they typed. "M. Rossi" on the door, Mario Rossi on
                          the books, and the reader can see both. */}
                      {r.member_name && r.member_name.toLowerCase() !== (r.name || '').toLowerCase() && (
                        <span className="block text-xs text-muted-foreground">on the register: {r.member_name}</span>
                      )}
                    </td>
                    <td className="px-3 py-2 break-all">{r.email || '-'}</td>
                    <td className="px-3 py-2">
                      <MemberTag reg={r} onLink={listClosed ? undefined : () => setLinking(r)} />
                      {!listClosed && !r.person && r.person_suggestion && (
                        <div className="mt-1.5">
                          <SamePersonPrompt compact person={r.person_suggestion} busy={linkingPerson === r.id}
                            onYes={() => answerPerson(r, r.person_suggestion!, true)} onNo={() => answerPerson(r, r.person_suggestion!, false)} />
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {!listClosed && (
                        <MoreMenu
                          label={`More actions for ${r.name}`}
                          title={r.name}
                          actions={[{ key: 'remove', label: 'Remove from this event', icon: Trash2, destructive: true, onSelect: () => askRemove(r) }]}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {/* THE WAITING LIST, in the order places are given. Nobody here is on
          the door list: when a place frees up the first person is moved
          across and emailed their ticket, by the database, at once. */}
      {waitlist.length > 0 && (
        <div className="mt-6">
          <h3 className="font-serif text-lg text-accent inline-flex items-center gap-2">
            Waiting list <span className="font-body text-sm text-muted-foreground">({waitlist.length})</span>
            <HelpDot page="events-attendance" topic="waitlist" />
          </h3>
          <ol className="mt-2 border border-separator divide-y divide-separator font-body text-sm">
            {waitlist.map((w, i) => (
              <li key={w.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3 py-2">
                <span className="w-6 tabular-nums text-muted-foreground">{i + 1}.</span>
                <span className="text-foreground">{w.name}</span>
                <span className="text-muted-foreground break-all">{w.email}</span>
                <span className="text-xs text-muted-foreground">{w.is_member ? 'Member' : 'Guest'}{w.programme || w.affiliation ? ` · ${w.programme || w.affiliation}` : ''}</span>
                <span className="ml-auto text-xs text-muted-foreground">joined {formatStamp(w.created_at)}</span>
                {access.canManage('events-attendance') && !listClosed && !selecting && (
                  <Button variant="outline" size="sm" className="h-11 lg:h-9 shrink-0" disabled={admitting !== null} onClick={() => askAdmit(w)} aria-label={`Admit ${w.name} now`}>
                    {admitting === w.id ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <UserCheck className="h-4 w-4 mr-2" />}Admit now
                  </Button>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}

      {currentEvent?.online && (
        <TeamsImportDialog key={currentEvent.id} open={importOpen} onOpenChange={setImportOpen} event={currentEvent} onDone={() => loadRegs(currentEvent.id)} />
      )}

      {confirmDialog}
      <LinkMemberDialog
        reg={linking}
        onOpenChange={(o) => { if (!o) setLinking(null); }}
        onLinked={(reg, res: LinkResult) => setRegs((p) => p.map((x) => (x.id === reg.id ? {
          ...x,
          member_id: res.member_id,
          member_name: res.member_name,
          member_division: res.member_division,
          member_match: res.member_id ? 'manual' : 'none',
          member_ambiguous: false,
          member_declined: !res.member_id,
          member_candidates: [],
        } : x)))}
      />

      {eventId && (
        <CheckinScanner
          open={scanOpen}
          onClose={() => { setScanOpen(false); setCameraRequest(null); }}
          eventId={eventId}
          eventTitle={currentEvent?.title ?? ''}
          cameraRequest={cameraRequest}
          stats={{ checkedIn: regs.filter((x) => x.attended).length, total: regs.length }}
          onCheckedIn={(id, at) => setRegs((p) => p.map((x) => (x.id === id ? { ...x, attended: true, checked_in_at: at ?? x.checked_in_at } : x)))}
          onStatus={applyStatus}
        />
      )}
    </div>
  );
}

/**
 * What is known about this person, in one mark.
 *
 * The evidence is carried into the label rather than flattened to
 * "Member", because the answers are not equally certain and a reader
 * deciding whether to let somebody in should be able to tell a fact from
 * a good guess. The tooltip says which.
 *
 * WHO A ROW IS CAN BE SETTLED HERE. A name two members share reads "Needs
 * linking" and is counted for nobody until somebody presses it and says
 * which member it is. Any other mark can be pressed too, to correct it,
 * while the list is open (`onLink`).
 */
function MemberTag({ reg, onLink }: { reg: EventRegistration; onLink?: () => void }) {
  const match = matchOf(reg);
  const isMember = isRecognisedMember(reg);

  let mark: JSX.Element;
  if (reg.member_ambiguous) {
    mark = (
      <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-amber-700">
        <AlertTriangle className="h-3 w-3" aria-hidden />Needs linking
      </span>
    );
  } else if (!isMember && reg.person) {
    // A guest who is somebody we know (Step 108): an alumnus or a former
    // member, said so by the organiser.
    mark = (
      <span className="inline-flex flex-wrap items-center gap-x-1 text-xs text-accent">
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <UserCheck className="h-3 w-3 shrink-0" aria-hidden />{reg.person.alumnus ? 'Alumnus' : 'Former member'}
        </span>
        <span className="whitespace-nowrap text-muted-foreground">· {reg.person.name}</span>
      </span>
    );
  } else if (!isMember) {
    mark = (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        {reg.member_declined ? 'Guest · not a member' : 'Guest'}
      </span>
    );
  } else {
    // A name match is the one worth flagging as probable rather than certain.
    const probable = match === 'name';
    /* EACH PART WRAPS AS A UNIT. On a phone the tag broke inside its own
       phrases - "matched by / email", "Macro / Research" - which reads as
       two half-facts. The line may wrap between the parts; none of them
       may wrap inside itself. */
    mark = (
      <span className={`inline-flex flex-wrap items-center gap-x-1 text-xs ${probable ? 'text-amber-700' : 'text-emerald-700'}`}>
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <UserCheck className="h-3 w-3 shrink-0" aria-hidden />{reg.member_name && match === 'manual' ? reg.member_name : 'Member'}
        </span>
        <span className="text-muted-foreground whitespace-nowrap">· {MEMBER_MATCH_LABELS[match].toLowerCase()}</span>
        {reg.member_division && (
          <span className="text-muted-foreground whitespace-nowrap">· {divisionLabels[reg.member_division]}</span>
        )}
      </span>
    );
  }

  const note = reg.member_ambiguous
    ? 'The name matches more than one member, so it is counted for nobody. Press to choose the member.'
    : reg.member_declined ? 'Somebody marked this registration as not a member.' : MEMBER_MATCH_NOTE[isMember ? match : 'none'];
  if (!onLink) return <span title={note}>{mark}</span>;
  return (
    <button
      type="button"
      onClick={onLink}
      title={reg.member_ambiguous ? note : `${note} Press to change who this is.`}
      aria-label={reg.member_ambiguous ? `Needs linking: choose which member ${reg.name} is` : `Change who ${reg.name} is`}
      className={`text-left underline-offset-2 hover:underline max-lg:min-h-11 ${reg.member_ambiguous ? 'border border-amber-600/50 bg-amber-50 px-1.5 py-0.5' : ''}`}
    >
      {mark}
    </button>
  );
}
