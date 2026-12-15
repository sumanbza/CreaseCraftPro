import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { auth, db } from './config/firebase';
import { getToken } from "firebase/messaging";
import { messaging } from "./config/firebase"; // Make sure 'messaging' is exported from your config file
import { 
  collection,
  addDoc,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  writeBatch
} from 'firebase/firestore';
import { useLiveQueries } from './hooks/useLiveQueries';
import { computeCapabilities, sameCaps, membershipId, JOIN_CAPS, hasCap, hasAnyCap, CLUB_VIEW_CAPS, PLANNER_CAPS, ROSTER_TAB_CAPS } from './lib/capabilities';
import { getMyPartOfPlan } from './lib/planVisibility';
import { attendanceId, ownAttendance } from './lib/attendance';
import AttendanceRegister from './components/AttendanceRegister';
import AttendanceSummary from './components/AttendanceSummary';
import ClubSeasons from './components/ClubSeasons';
import ProfileModal from './components/ProfileModal';
import { profileSummary } from './lib/profile';
import { computeAcwr, PERSONAL } from './lib/workload';
import LogSessionModal from './components/LogSessionModal';
import WorkloadHistory from './components/WorkloadHistory';
import WorkloadTrend from './components/WorkloadTrend';
import DrillsChecklist from './components/DrillsChecklist';
import ClubDrillsLibrary from './components/ClubDrillsLibrary';
import PlayerDrillsLibrary from './components/PlayerDrillsLibrary';
import { drillsForPlayer, newDrillId, LIMITS as DRILL_LIMITS } from './lib/drillLibrary';
import { weekStartMonday, toggleDrill } from './lib/drills';
import PersonalSessionModal from './components/PersonalSessionModal';
import { numberOr, oneWeekLater, reminderAtFor } from './lib/personalPlans';
import { defaultSeason, seasonForDate, sortSeasons, inRange } from './lib/seasons';
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  sendPasswordResetEmail,
  signOut, 
  onAuthStateChanged 
} from 'firebase/auth';

const MASTER_CAPABILITIES_CATALOGUE = [
  { key: 'manage_club_settings', label: 'Manage Club Settings & Codes', category: 'Club & Roster' },
  { key: 'manage_squads', label: 'Create & Manage Sub-Squads', category: 'Club & Roster' },
  { key: 'manage_roster', label: 'Manage Member Roster & Assignments', category: 'Club & Roster' },
  { key: 'configure_roles', label: 'Configure Custom Roles & Capabilities', category: 'Club & Roster' },
  { key: 'create_zone_plans', label: 'Create & Publish Training Plans', category: 'Planner & Allocator' },
  { key: 'edit_zone_plans', label: 'Edit & Delete Training Plans', category: 'Planner & Allocator' },
  { key: 'view_full_schedule', label: 'View Full Club Training Schedule', category: 'Planner & Allocator' },
  { key: 'view_squad_schedule', label: 'View Assigned Squad Schedule & Polls', category: 'Planner & Allocator' },
  { key: 'view_poll_results', label: 'View Live Attendance Poll Results', category: 'Planner & Allocator' },
  { key: 'mark_attendance', label: 'Mark Session Attendance & View Attendance Summary', category: 'Planner & Allocator' },
  { key: 'manage_drills', label: "Manage Drills Library & This Week's Drills", category: 'Planner & Allocator' },
  { key: 'broadcast_announcements', label: 'Broadcast Club & Squad Announcements', category: 'Communication' },
  { key: 'view_squad_health_matrix', label: 'View Squad Health & ACWR Matrix', category: 'Medical & Workload' },
  { key: 'log_own_workload', label: 'Verify & Log Personal Workload', category: 'Medical & Workload' }
];

const EMPTY_LIST = [];

// Unique-enough ids for squads, series and similar client-made ids.
const newId = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// Installed as an app (home screen / desktop) rather than open in a browser tab.
const isRunningInstalled = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true);

// iPhone/iPad (iPadOS reports itself as a Mac with touch). iOS has no install
// prompt: people add the app with Safari's Share > Add to Home Screen.
const isIosDevice = () =>
  typeof navigator !== 'undefined' &&
  (/iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

// Merge Firestore result lists, de-duplicating by document id.
const mergeById = (...lists) => {
  const byId = new Map();
  for (const list of lists) for (const item of list || []) byId.set(item.id, item);
  return [...byId.values()];
};

const IconShieldAlert = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <line x1="12" y1="8" x2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
  </svg>
);

const IconUsers = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

const IconActivity = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
  </svg>
);

const IconGrid = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" />
  </svg>
);

const IconMegaphone = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 2L11 13" /><path d="M22 2l-7 20-4-9-9-4 20-7z" />
  </svg>
);

const IconPlus = () => (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const IconCheckCircle = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" />
  </svg>
);

const IconUser = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
  </svg>
);

export default function App() {
  const [userProfile, setUserProfile] = useState(null);
  const [authMode, setAuthMode] = useState('SIGNIN');
  const [showAuthModal, setShowAuthModal] = useState(true);
  const [showClubOnboardingModal, setShowClubOnboardingModal] = useState(false);
  const [onboardingTab, setOnboardingTab] = useState('CREATE');
  const [authError, setAuthError] = useState('');
  const [authInfo, setAuthInfo] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [onboardingError, setOnboardingError] = useState('');
  const [expandedMembers, setExpandedMembers] = useState({});
  const [expandedRoles, setExpandedRoles] = useState({});
  const [lastReadAnnouncementTime, setLastReadAnnouncementTime] = useState(() => {
    return localStorage.getItem('last_read_announcements') || '1970-01-01T00:00:00.000Z';
  });

  // Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');

  const [newClubName, setNewClubName] = useState('');
  const [newClubAbbr, setNewClubAbbr] = useState('');
  const [newClubCode, setNewClubCode] = useState('');
  const [joinClubCode, setJoinClubCode] = useState('');

  // New Role Creator State for Capability Matrix
  const [newRoleName, setNewRoleName] = useState('');
  const [selectedCapabilities, setSelectedCapabilities] = useState([]);

  // Firestore data (clubs, memberships, logs, plans, ...) is loaded further
  // down by useLiveQueries, scoped to the signed-in user and their clubs.

  // Active Context
  const [activeClubId, setActiveClubId] = useState('club-personal');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [notification, setNotification] = useState(null);

  // Unified Training Hub Filtering & Pagination State
  const [trainingFeedPage, setTrainingFeedPage] = useState(1);
  const [clubPlansPage, setClubPlansPage] = useState(1);
  // Club Training Planner season filter: 'DEFAULT' (current season, else all),
  // 'season:<id>', 'ALL', or 'NONE' (sessions outside every season).
  const [plannerSeason, setPlannerSeason] = useState('DEFAULT');
  const [unifiedDateJump, setUnifiedDateJump] = useState('');
  const [trainingFilterType, setTrainingFilterType] = useState('ALL');
  const [expandedUnifiedSessionIds, setExpandedUnifiedSessionIds] = useState({});
  const [expandedClubPlanIds, setExpandedClubPlanIds] = useState({});
  const ITEMS_PER_PAGE = 5;

  // Verification & Form Modals
  const [completionTarget, setCompletionTarget] = useState(null);
  const [actualBalls, setActualBalls] = useState(36);
  const [actualRPE, setActualRPE] = useState(7);
  const [actualSoreness, setActualSoreness] = useState(2);

  const [showCreatePlanModal, setShowCreatePlanModal] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [newPlanTitle, setNewPlanTitle] = useState('');
  const [newPlanDate, setNewPlanDate] = useState('2026-08-04');
  const [newPlanTime, setNewPlanTime] = useState('6:00 PM - 7:30 PM');
  const [newPollEnabled, setNewPollEnabled] = useState(true);
  const [newVisibleToPlayers, setNewVisibleToPlayers] = useState(true);

  // Announcement Modal State
  const [showAnnouncementModal, setShowAnnouncementModal] = useState(false);
  const [newAnnTitle, setNewAnnTitle] = useState('');
  const [newAnnMessage, setNewAnnMessage] = useState('');
  const [newAnnTargetSquadId, setNewAnnTargetSquadId] = useState('ALL');

  // Personal session form: null (closed) or { plan } (plan null = new session)
  const [personalEditor, setPersonalEditor] = useState(null);
  // Deleting a session that belongs to a weekly series: { plan } while asking.
  const [seriesDelete, setSeriesDelete] = useState(null);

  // Zone Allocator Form State
  const [newNetLanes, setNewNetLanes] = useState([
    { id: 'lane-1', name: 'Lane 1: High Pace Match Sim', batters: '', bowlersText: '', squadIds: [] },
    { id: 'lane-2', name: 'Lane 2: Technical Spin & Flight', batters: '', bowlersText: '', squadIds: [] }
  ]);
  const [newCustomZones, setNewCustomZones] = useState([
    { id: 'zone-2', title: 'Zone 2: Center Wicket Scenario', activityText: 'T20 Death Overs Match Sim', squadIds: [] },
    { id: 'zone-3', title: 'Zone 3: Fielding & Boundary Relay', activityText: 'High-Ball & Boundary Relay Catching', squadIds: [] }
  ]);

  const localISODate = (d = new Date()) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().split('T')[0];
	const todayFormatted = localISODate(); // recomputed each render
  // Date one week from now, used when duplicating a plan for next week.
  const getNextWeekFormatted = () => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return localISODate(d);
  };

  // Each message stays for 3.5s; a newer message restarts the timer so an
  // older timer can't clear it early.
  const notifyTimerRef = useRef(null);
  const triggerNotify = (msg, type = 'info') => {
    setNotification({ msg, type });
    clearTimeout(notifyTimerRef.current);
    notifyTimerRef.current = setTimeout(() => setNotification(null), 3500);
  };

  // ---- Install as an app (PWA) ---------------------------------------------
  // Chrome/Edge/Android fire `beforeinstallprompt`; we keep it and show our own
  // "Install App" button. iOS has no prompt, so the button opens instructions.
  const [showProfile, setShowProfile] = useState(false);
  // Log Session dialog: null (closed) or { log } (log null = new entry).
  const [logEditor, setLogEditor] = useState(null);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installHelp, setInstallHelp] = useState(null); // null | 'install' | 'push'
  const [isInstalled, setIsInstalled] = useState(isRunningInstalled);
  const isIos = isIosDevice();
  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setInstallPrompt(e); };
    const onInstalled = () => { setInstallPrompt(null); setIsInstalled(true); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);
  const canOfferInstall = !isInstalled && (!!installPrompt || isIos);
  const handleInstallClick = async () => {
    if (installPrompt) {
      installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      setInstallPrompt(null);
      if (outcome === 'accepted') triggerNotify('CreaseCraft is installed. Open it from your home screen or apps list.', 'success');
    } else if (isIos) {
      setInstallHelp('install');
    }
  };

  useEffect(() => {
    if (!auth) return;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          const userDocRef = doc(db, 'users', firebaseUser.uid);
          const userSnap = await getDoc(userDocRef);
          if (userSnap.exists()) {
            setUserProfile({ uid: firebaseUser.uid, ...userSnap.data() });
          } else {
            const profileData = {
              uid: firebaseUser.uid,
              name: firebaseUser.displayName || (firebaseUser.email ? firebaseUser.email.split('@')[0] : 'Athlete'),
              email: firebaseUser.email,
              discipline: 'Fast Bowler',
              bowlingArm: 'Right-arm'
            };
            await setDoc(userDocRef, profileData);
            setUserProfile(profileData);
          }
        } catch (err) {
          console.error("Error fetching user profile:", err);
          setUserProfile({
            uid: firebaseUser.uid,
            name: firebaseUser.email ? firebaseUser.email.split('@')[0] : 'Athlete',
            email: firebaseUser.email,
            discipline: 'Fast Bowler',
            bowlingArm: 'Right-arm'
          });
        }
      } else {
        setUserProfile(null);
      }
    });

    return () => unsubscribe();
  }, [auth]);

  const currentHuman = useMemo(() => {
    if (userProfile) return userProfile;
    if (auth?.currentUser) {
      return {
        uid: auth.currentUser.uid,
        name: auth.currentUser.displayName || auth.currentUser.email?.split('@')[0] || 'Athlete',
        email: auth.currentUser.email,
        discipline: 'Fast Bowler',
        bowlingArm: 'Right-arm'
      };
    }
    return { uid: 'guest-user', name: 'Guest Athlete', email: 'guest@creasecraft.pro', discipline: 'Fast Bowler', bowlingArm: 'Right-arm' };
  }, [userProfile]);

  // ---------------------------------------------------------------------------
  // Firestore data, scoped to what the signed-in user is allowed to see.
  // Stage 1 loads the user's own documents; stage 2 loads each club they belong
  // to. These queries mirror firestore.rules: widening one here without a
  // matching rule will just produce a permission-denied listener error.
  // ---------------------------------------------------------------------------
  const signedInUid = userProfile?.uid && auth?.currentUser?.uid === userProfile.uid ? userProfile.uid : null;

  const ownData = useLiveQueries(!signedInUid ? [] : [
    { key: `myMemberships:${signedInUid}`, collection: 'memberships', ref: query(collection(db, 'memberships'), where('userId', '==', signedInUid)) },
    { key: `myLogs:${signedInUid}`, collection: 'logs', ref: query(collection(db, 'logs'), where('userId', '==', signedInUid)) },
    { key: `myPersonalPlans:${signedInUid}`, collection: 'personal_plans', ref: query(collection(db, 'personal_plans'), where('userId', '==', signedInUid)) },
    { key: `myAttendance:${signedInUid}`, collection: 'attendance', ref: query(collection(db, 'attendance'), where('userId', '==', signedInUid)) },
  ]);

  const myMembershipDocs = ownData.memberships || EMPTY_LIST;
  const clubSpecs = [];
  for (const m of myMembershipDocs) {
    const clubId = m.clubId;
    // Wait until the server has a new membership, or the club reads are denied.
    if (!clubId || m._unconfirmed) continue;
    const byClub = (name) => query(collection(db, name), where('clubId', '==', clubId));
    clubSpecs.push(
      { key: `club:${clubId}`, collection: 'clubs', ref: doc(db, 'clubs', clubId), isDoc: true },
      { key: `roster:${clubId}`, collection: 'memberships', ref: byClub('memberships') },
      { key: `zonePlans:${clubId}`, collection: 'zone_plans', ref: byClub('zone_plans') },
      { key: `polls:${clubId}`, collection: 'poll_responses', ref: byClub('poll_responses') },
      { key: `announcements:${clubId}`, collection: 'announcements', ref: byClub('announcements') },
      { key: `drills:${clubId}`, collection: 'drills', ref: byClub('drills') }
    );
    // Club workload logs are medical data: only members allowed to view the
    // squad health matrix may read them (enforced by the rules on `caps`).
    const caps = Array.isArray(m.caps) ? m.caps : computeCapabilities(m.roles, []);
    if (caps.includes('*') || caps.includes('view_squad_health_matrix')) {
      clubSpecs.push({ key: `clubLogs:${clubId}`, collection: 'logs', ref: byClub('logs') });
    }
    // The club's attendance registers: only for members who mark attendance.
    if (caps.includes('*') || caps.includes('mark_attendance')) {
      clubSpecs.push({ key: `clubAttendance:${clubId}`, collection: 'attendance', ref: byClub('attendance') });
    }
  }
  const clubData = useLiveQueries(clubSpecs);

  const clubs = clubData.clubs || EMPTY_LIST;
  const memberships = useMemo(() => mergeById(ownData.memberships, clubData.memberships), [ownData.memberships, clubData.memberships]);
  const globalLogs = useMemo(() => mergeById(ownData.logs, clubData.logs), [ownData.logs, clubData.logs]);
  const personalPlans = ownData.personal_plans || EMPTY_LIST;
  const zonePlans = clubData.zone_plans || EMPTY_LIST;
  const pollResponses = clubData.poll_responses || EMPTY_LIST;
  const announcements = clubData.announcements || EMPTY_LIST;
  const allClubDrills = clubData.drills || EMPTY_LIST;
  const attendanceRecords = useMemo(() => mergeById(ownData.attendance, clubData.attendance), [ownData.attendance, clubData.attendance]);

  // Other members' user documents (email, push token) are private, so names and
  // disciplines shown on rosters come from fields copied onto each membership.
  const allUsers = useMemo(() => {
    const byId = new Map();
    for (const m of memberships) {
      if (m.userId && !byId.has(m.userId)) {
        byId.set(m.userId, { id: m.userId, uid: m.userId, name: m.userName, discipline: m.discipline });
      }
    }
    if (userProfile?.uid) byId.set(userProfile.uid, { ...userProfile, id: userProfile.uid });
    return [...byId.values()];
  }, [memberships, userProfile]);

  // Keep the name/discipline copied onto my memberships in step with my profile.
  useEffect(() => {
    if (!signedInUid || !userProfile) return;
    for (const m of myMembershipDocs) {
      const patch = {};
      if (userProfile.name && m.userName !== userProfile.name) patch.userName = userProfile.name;
      if (userProfile.discipline && m.discipline !== userProfile.discipline) patch.discipline = userProfile.discipline;
      if (Object.keys(patch).length > 0) {
        updateDoc(doc(db, 'memberships', m.id), patch).catch(err => console.warn('Could not sync membership profile fields:', err));
      }
    }
  }, [signedInUid, userProfile, myMembershipDocs]);

  // Password reset: Firebase emails a link to its hosted reset page, which
  // then returns to this app. The same confirmation is shown whether or not
  // the address has an account, so the form can't be used to look up members.
  const handlePasswordReset = async () => {
    const address = email.trim();
    setAuthError('');
    setAuthInfo('');
    setAuthBusy(true);
    try {
      try {
        await sendPasswordResetEmail(auth, address, { url: window.location.origin });
      } catch (err) {
        // Preview links and other domains not on Firebase Auth's authorised
        // list can't be used as the return address; send the plain email then.
        if (['auth/unauthorized-continue-uri', 'auth/invalid-continue-uri'].includes(err.code)) {
          await sendPasswordResetEmail(auth, address);
        } else {
          throw err;
        }
      }
      setAuthInfo(`If an account exists for ${address}, we've emailed a link to reset your password. Check your inbox (and spam folder), then come back and sign in.`);
    } catch (err) {
      if (err.code === 'auth/user-not-found') {
        setAuthInfo(`If an account exists for ${address}, we've emailed a link to reset your password. Check your inbox (and spam folder), then come back and sign in.`);
      } else if (err.code === 'auth/invalid-email' || err.code === 'auth/missing-email') {
        setAuthError('Enter a valid email address.');
      } else if (err.code === 'auth/too-many-requests') {
        setAuthError('Too many attempts. Please wait a few minutes and try again.');
      } else if (err.code === 'auth/network-request-failed') {
        setAuthError("Couldn't reach the server. Check your connection and try again.");
      } else {
        console.error('Password reset error:', err);
        setAuthError("Couldn't send the reset email. Please try again.");
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const switchAuthMode = (mode) => {
    setAuthMode(mode);
    setAuthError('');
    setAuthInfo('');
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    if (authMode === 'RESET') {
      await handlePasswordReset();
      return;
    }
    setAuthError('');
    setAuthInfo('');

    try {
      if (authMode === 'SIGNUP') {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        const profileData = {
          uid: user.uid,
          name: fullName.trim() || email.split('@')[0],
          email: email.trim(),
          discipline: 'Fast Bowler',
          bowlingArm: 'Right-arm',
          createdAt: new Date().toISOString()
        };

        await setDoc(doc(db, 'users', user.uid), profileData);
        setUserProfile(profileData);
        triggerNotify('Account registered in Firebase Auth & Firestore!', 'success');
      } else {
        await signInWithEmailAndPassword(auth, email, password);
        triggerNotify('Signed in successfully!', 'success');
      }
      setShowAuthModal(false);
    } catch (err) {
      console.error("Firebase auth error:", err);
      let msg = err.message || 'Authentication failed.';
      if (err.code === 'auth/email-already-in-use') msg = 'Email address is already registered.';
      if (err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
        msg = 'Invalid email or password.';
      }
      if (err.code === 'auth/weak-password') msg = 'Password should be at least 6 characters.';
      setAuthError(msg);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch(err) {
      console.error(err);
    }
    setUserProfile(null);
    setActiveClubId('club-personal');
    setActiveTab('dashboard');
    setAuthMode('SIGNIN');
    setShowAuthModal(true);
    triggerNotify('Signed out of CreaseCraft.', 'info');
  };

  const requestPushNotifications = async () => {
    // iPhones only allow push for apps added to the home screen (iOS 16.4+).
    if (isIos && !isInstalled) {
      setInstallHelp('push');
      return;
    }
    if (!('Notification' in window)) {
      triggerNotify('This browser does not support push notifications.', 'info');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        triggerNotify('Push notification permissions granted! ✓', 'success');

        const currentToken = await getToken(messaging);

        if (currentToken && auth?.currentUser) {
          await updateDoc(doc(db, 'users', auth.currentUser.uid), {
            fcmPushEnabled: true,
            fcmToken: currentToken,
            updatedAt: new Date().toISOString()
          });
          console.log("FCM Token saved successfully:", currentToken);
        }
      } else {
        triggerNotify('Notification permission denied.', 'info');
      }
    } catch (err) {
      console.error("Error requesting push permission or token:", err);
    }
  };

  const isPersonalWorkspace = activeClubId === 'club-personal';
  
  const currentClub = useMemo(() => {
    if (isPersonalWorkspace) {
      return { id: 'club-personal', name: 'Personal', code: 'IND', squads: [], customRoles: [] };
    }
    const found = clubs.find(c => c.id === activeClubId);
    if (found) {
      return {
        ...found,
        customRoles: Array.isArray(found.customRoles) ? found.customRoles : [],
        squads: Array.isArray(found.squads) ? found.squads : []
      };
    }
    return clubs[0] || { id: activeClubId, name: 'Cloud Workspace', code: 'CC', squads: [], customRoles: [] };
  }, [clubs, activeClubId, isPersonalWorkspace]);

  const currentUserMembership = useMemo(() => {
    if (isPersonalWorkspace) return null;
    const activeUid = currentHuman.uid || auth.currentUser?.uid;
    return memberships.find(m => m.clubId === activeClubId && (m.userId === activeUid || m.userId === userProfile?.uid));
  }, [memberships, activeClubId, currentHuman, userProfile, isPersonalWorkspace]);

  // My capabilities in each club I belong to, from that club's permissions
  // matrix (role definitions). Role names never grant access by themselves.
  const myClubCaps = useMemo(() => {
    const uid = signedInUid || userProfile?.uid;
    const out = {};
    for (const m of memberships) {
      if (m.userId !== uid || !m.clubId) continue;
      const club = clubs.find(c => c.id === m.clubId);
      out[m.clubId] = club ? computeCapabilities(m.roles, club.customRoles) : (Array.isArray(m.caps) ? m.caps : []);
    }
    return out;
  }, [memberships, clubs, signedInUid, userProfile]);

  const canIn = useCallback((clubId, capabilityKey) => hasCap(myClubCaps[clubId], capabilityKey), [myClubCaps]);

  // Capability check for the active workspace. Personal Mode has no club, so
  // only the player's own actions apply there; club-specific checks in the
  // Personal view use canIn(clubId, ...).
  const can = useMemo(() => {
    return (capabilityKey) => {
      if (isPersonalWorkspace) {
        return ['log_own_workload', 'view_squad_schedule'].includes(capabilityKey);
      }
      return canIn(activeClubId, capabilityKey);
    };
  }, [isPersonalWorkspace, canIn, activeClubId]);

  // firestore.rules authorise club actions from the `caps` list stored on each
  // membership. When roles or role definitions change, a member who manages
  // the roster (or roles) recomputes everyone's caps for the active club.
  const activeClubLoaded = clubs.some(c => c.id === activeClubId);
  useEffect(() => {
    if (!signedInUid || isPersonalWorkspace || !activeClubLoaded) return;
    if (!can('manage_roster') && !can('configure_roles')) return;

    const stale = memberships
      .filter(m => m.clubId === activeClubId)
      .map(m => ({ m, caps: computeCapabilities(m.roles, currentClub.customRoles) }))
      .filter(({ m, caps }) => !Array.isArray(m.caps) || !sameCaps(m.caps, caps));
    if (stale.length === 0) return;

    const batch = writeBatch(db);
    stale.slice(0, 450).forEach(({ m, caps }) => batch.update(doc(db, 'memberships', m.id), { caps }));
    batch.commit().catch(err => console.warn('Could not sync member capabilities:', err));
  }, [signedInUid, isPersonalWorkspace, activeClubLoaded, activeClubId, can, memberships, currentClub]);

  const userMemberships = useMemo(() => {
    const activeUid = currentHuman.uid || auth.currentUser?.uid;
    return memberships.filter(m => 
      m.userId === activeUid || 
      m.userId === userProfile?.uid || 
      (auth.currentUser && m.userId === auth.currentUser.uid)
    );
  }, [memberships, currentHuman, userProfile]);

  // Clubs offered in the "Managing:" menu: those where my roles grant at least
  // one club-management capability. Members with only the player capabilities
  // use the club from their Personal view.
  const clubViewClubs = useMemo(() => {
    return userMemberships
      .map(m => clubs.find(c => c.id === m.clubId))
      .filter(club => club && hasAnyCap(myClubCaps[club.id], CLUB_VIEW_CAPS));
  }, [userMemberships, clubs, myClubCaps]);

  // First club-view tab I am allowed to open.
  const firstClubTab = (clubId) => {
    const caps = myClubCaps[clubId];
    if (hasAnyCap(caps, PLANNER_CAPS)) return 'allocator';
    if (hasCap(caps, 'view_squad_health_matrix')) return 'matrix';
    if (hasAnyCap(caps, ROSTER_TAB_CAPS)) return 'roster';
    if (hasCap(caps, 'manage_drills')) return 'drills';
    return 'announcements';
  };

  // If my roles change and I lose club-view access, fall back to Personal Mode.
  // Only after the club had been confirmed as allowed: a club I just created or
  // switched to may not have loaded yet.
  const activeClubAllowed = isPersonalWorkspace || clubViewClubs.some(c => c.id === activeClubId);
  const lastAllowedClubRef = useRef(null);
  useEffect(() => {
    if (isPersonalWorkspace) return;
    if (activeClubAllowed) {
      lastAllowedClubRef.current = activeClubId;
    } else if (lastAllowedClubRef.current === activeClubId) {
      lastAllowedClubRef.current = null;
      setActiveClubId('club-personal');
      setActiveTab('personal-planner');
    }
  }, [isPersonalWorkspace, activeClubAllowed, activeClubId]);

  const currentUserAssignedSquadIds = useMemo(() => {
    if (!isPersonalWorkspace && currentUserMembership) {
      const sIds = currentUserMembership.squadIds;
      return Array.isArray(sIds) ? sIds : [sIds].filter(Boolean);
    }
    
    const allSquads = [];
    userMemberships.forEach(m => {
      if (Array.isArray(m.squadIds)) {
        allSquads.push(...m.squadIds);
      } else if (m.squadIds) {
        allSquads.push(m.squadIds);
      }
    });
    return [...new Set(allSquads)];
  }, [isPersonalWorkspace, currentUserMembership, userMemberships]);

  // My squads in a given club plus my display name: what decides which parts
  // of a club plan I see in my Training Planner (see lib/planVisibility.js).
  const mySquadsAndName = useCallback((clubId) => {
    const membership = userMemberships.find(m => m.clubId === clubId);
    const squadIds = Array.isArray(membership?.squadIds) ? membership.squadIds : [membership?.squadIds].filter(Boolean);
    return { squadIds, name: currentHuman.name || '' };
  }, [userMemberships, currentHuman]);

  const unifiedTrainingFeed = useMemo(() => {
    const activeUid = currentHuman.uid || auth.currentUser?.uid;
    
    const rawPersonal = personalPlans.filter(p => 
      p.userId === activeUid || 
      p.userId === userProfile?.uid || 
      (auth.currentUser && p.userId === auth.currentUser.uid) ||
      !p.userId
    ).map(p => ({
      ...p,
      sourceType: 'PERSONAL',
      tagLabel: 'Personal',
      badgeColor: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
    }));

    const userClubIds = userMemberships.map(m => m.clubId);

    const rawClubPlans = zonePlans.filter(p => {
      if (!userClubIds.includes(p.clubId)) return false;
      // Personal view: only published plans of clubs where my roles allow
      // viewing my assigned schedule. Drafts stay in the Club Training Planner.
      if (p.visibleToPlayers === false) return false;
      if (!canIn(p.clubId, 'view_squad_schedule')) return false;

      // Show the session only if one of its zones or net lanes is assigned to
      // my squad, or I am named in one of its net lanes. Unassigned activities are shown to
      // nobody. (Applies to coaches too: the full plan lives in the Club
      // Training Planner.)
      if (!getMyPartOfPlan(p, mySquadsAndName(p.clubId)).visible) return false;

      return true;
    }).map(p => {
      const parentClub = clubs.find(c => c.id === p.clubId);
      const abbr = parentClub ? (parentClub.abbreviation || parentClub.code || 'CLUB') : 'CLUB';
      return {
        ...p,
        sourceType: 'CLUB',
        clubId: p.clubId,
        tagLabel: abbr,
        badgeColor: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
      };
    });

    let combined = [...rawPersonal, ...rawClubPlans];
    combined.sort((a, b) => new Date(b.date) - new Date(a.date));

    if (trainingFilterType === 'PERSONAL') {
      combined = combined.filter(item => item.sourceType === 'PERSONAL');
    } else if (trainingFilterType !== 'ALL') {
      combined = combined.filter(item => item.sourceType === 'CLUB' && item.clubId === trainingFilterType);
    }

    if (unifiedDateJump) {
      combined = combined.filter(item => item.date === unifiedDateJump);
    }

    return combined;
  }, [personalPlans, zonePlans, userMemberships, clubs, currentHuman, userProfile, trainingFilterType, unifiedDateJump, canIn, mySquadsAndName]);

  const paginatedUnifiedFeed = useMemo(() => {
    const start = (trainingFeedPage - 1) * ITEMS_PER_PAGE;
    return unifiedTrainingFeed.slice(start, start + ITEMS_PER_PAGE);
  }, [unifiedTrainingFeed, trainingFeedPage]);

  // Paginated Club Training Plans for Club Workspace
  const allClubPlans = useMemo(() => {
    // Newest session date first; same-day plans by most recently created.
    return zonePlans
      .filter(p => p.clubId === activeClubId)
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))
        || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }, [zonePlans, activeClubId]);

  const clubSeasons = useMemo(() => sortSeasons(currentClub.seasons), [currentClub]);
  const effectivePlannerSeason = useMemo(() => {
    const valid = plannerSeason === 'ALL' || plannerSeason === 'NONE'
      || clubSeasons.some(s => `season:${s.id}` === plannerSeason);
    if (valid) return plannerSeason;
    const d = defaultSeason(clubSeasons, todayFormatted);
    return d ? `season:${d.id}` : 'ALL';
  }, [plannerSeason, clubSeasons, todayFormatted]);

  const clubWorkspacePlans = useMemo(() => {
    if (effectivePlannerSeason === 'ALL') return allClubPlans;
    if (effectivePlannerSeason === 'NONE') return allClubPlans.filter(p => !seasonForDate(clubSeasons, p.date));
    const season = clubSeasons.find(s => `season:${s.id}` === effectivePlannerSeason);
    return allClubPlans.filter(p => inRange(p.date, season.startDate, season.endDate));
  }, [allClubPlans, clubSeasons, effectivePlannerSeason]);

  // Session dates by plan id, so attendance counts in the season of the
  // session's current date even if it was moved after marking.
  const planDates = useMemo(() => new Map(zonePlans.map(p => [p.id, p.date])), [zonePlans]);

  const paginatedClubWorkspacePlans = useMemo(() => {
    const start = (clubPlansPage - 1) * ITEMS_PER_PAGE;
    return clubWorkspacePlans.slice(start, start + ITEMS_PER_PAGE);
  }, [clubWorkspacePlans, clubPlansPage]);

  // Announcements list
  const unifiedAnnouncements = useMemo(() => {
    const userClubIds = userMemberships.map(m => m.clubId);

    let list = announcements.filter(ann => {
      if (!isPersonalWorkspace) {
        return ann.clubId === activeClubId;
      }
      return userClubIds.includes(ann.clubId);
    });

    list = list.filter(ann => {
      const target = ann.targetSquadId || ann.squadId;
      if (!target || target.toUpperCase() === 'ALL' || target === '') {
        return true;
      }
      return currentUserAssignedSquadIds && currentUserAssignedSquadIds.includes(target);
    });

    list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return list;
  }, [isPersonalWorkspace, announcements, activeClubId, userMemberships, currentUserAssignedSquadIds]);

  const unreadAnnouncementsCount = useMemo(() => {
    return unifiedAnnouncements.filter(ann => new Date(ann.createdAt || 0) > new Date(lastReadAnnouncementTime)).length;
  }, [unifiedAnnouncements, lastReadAnnouncementTime]);

  const handleOpenAnnouncementsTab = () => {
    setActiveTab('announcements');
    const nowISO = new Date().toISOString();
    setLastReadAnnouncementTime(nowISO);
    localStorage.setItem('last_read_announcements', nowISO);
  };

  const resolveMemberFullName = (userId) => {
    const foundUser = allUsers.find(u => u.uid === userId || u.id === userId);
    if (foundUser && foundUser.name) return foundUser.name;
    if (userId === currentHuman.uid) return currentHuman.name;
    const fallback = userId.replace('user-', '').split('@')[0];
    return fallback.charAt(0).toUpperCase() + fallback.slice(1);
  };

  const clubRosterList = useMemo(() => {
    const activeMembers = memberships.filter(m => m.clubId === activeClubId);
    
    const roster = activeMembers.map(m => {
      const foundUser = allUsers.find(u => u.uid === m.userId || u.id === m.userId);
      const rolesArray = Array.isArray(m.roles) ? m.roles : [m.roles || 'Player'];
      const squadsArray = Array.isArray(m.squadIds) ? m.squadIds : [m.squadIds || ''];
      const fullName = resolveMemberFullName(m.userId);

      return {
        id: foundUser?.uid || foundUser?.id || m.userId,
        name: fullName,
        roles: rolesArray,
        squadIds: squadsArray,
        roleString: rolesArray.join(', ')
      };
    });

    if (!roster.some(r => r.id === currentHuman.uid) && userMemberships.some(m => m.clubId === activeClubId)) {
      roster.push({ id: currentHuman.uid, name: currentHuman.name, roles: ['Player'], squadIds: [], roleString: 'Player' });
    }

    return roster;
  }, [memberships, allUsers, activeClubId, currentHuman, userMemberships]);

  // True if changing (or removing, when newRoles is null) this membership
  // would leave the active club with no member holding every permission.
  const wouldLeaveClubWithoutFullAccess = (membershipDocId, newRoles) => {
    const defs = currentClub.customRoles;
    return !memberships
      .filter(m => m.clubId === activeClubId)
      .some(m => {
        if (m.id === membershipDocId) return newRoles !== null && computeCapabilities(newRoles, defs).includes('*');
        return computeCapabilities(m.roles, defs).includes('*');
      });
  };

  // ---- Player profile ---------------------------------------------------------
  // Saved to users/{uid}; the membership sync effect then copies the name and
  // role onto the player's club memberships so rosters update too.
  const saveProfile = async (patch) => {
    if (!signedInUid) {
      triggerNotify('Sign in to save your profile.', 'info');
      return;
    }
    await updateDoc(doc(db, 'users', signedInUid), { ...patch, updatedAt: new Date().toISOString() });
    setUserProfile(prev => ({ ...prev, ...patch }));
    setShowProfile(false);
    triggerNotify('Profile saved ✓', 'success');
  };

  // ---- Weekly drills checklist (saved on the profile, resets each Monday) ---------
  const drillWeekStart = weekStartMonday(todayFormatted);
  const handleToggleDrill = async (drillId) => {
    const previous = userProfile?.drillChecks;
    const next = toggleDrill(previous, drillId, drillWeekStart);
    setUserProfile(p => ({ ...p, drillChecks: next })); // show the tick straight away
    if (!signedInUid) return;
    try {
      await updateDoc(doc(db, 'users', signedInUid), { drillChecks: next });
    } catch (err) {
      console.error('Error saving drill:', err);
      setUserProfile(p => ({ ...p, drillChecks: previous }));
      triggerNotify("Couldn't save that tick. Check your connection and try again.", 'info');
    }
  };

  // ---- Drills: my own list, the club library and this week's drills ----------
  const myDrills = Array.isArray(userProfile?.myDrills) ? userProfile.myDrills : EMPTY_LIST;
  const myWeekIds = Array.isArray(userProfile?.myWeekIds) ? userProfile.myWeekIds : undefined;
  const playerDrills = useMemo(
    () => drillsForPlayer({ memberships: userMemberships, clubs, clubDrills: allClubDrills, myDrills, myWeekIds }),
    [userMemberships, clubs, allClubDrills, myDrills, myWeekIds]
  );
  // Saves my own drills and/or my weekly picks (both private, on my profile).
  const saveMyDrillData = async (patch) => {
    if (!signedInUid) return;
    await updateDoc(doc(db, 'users', signedInUid), patch);
    setUserProfile(p => ({ ...p, ...patch }));
  };
  const knownDrillIds = new Set(playerDrills.library.map(d => d.id));
  const currentPicks = () => [...playerDrills.pickedIds].filter(id => knownDrillIds.has(id));
  const toggleMyWeekDrill = async (id) => {
    const picks = currentPicks();
    const next = picks.includes(id) ? picks.filter(x => x !== id) : [...picks, id];
    if (next.length > DRILL_LIMITS.myWeekMax) { triggerNotify(`You can have up to ${DRILL_LIMITS.myWeekMax} drills in your week.`, 'info'); return; }
    try {
      await saveMyDrillData({ myWeekIds: next });
    } catch (err) {
      console.error('Error saving my week:', err);
      triggerNotify("Couldn't save your week. Check your connection and try again.", 'info');
    }
  };
  // Thrown errors are shown inside the drill form.
  const saveMyDrill = async (fields, existingId) => {
    if (existingId) {
      await saveMyDrillData({ myDrills: myDrills.map(d => d.id === existingId ? { ...d, ...fields } : d) });
      triggerNotify('Drill saved ✓', 'success');
      return;
    }
    if (myDrills.length >= DRILL_LIMITS.myDrillsMax) throw new Error('full');
    const drill = { id: newDrillId(), ...fields };
    // A new drill goes straight into my week.
    await saveMyDrillData({ myDrills: [...myDrills, drill], myWeekIds: [...currentPicks(), drill.id].slice(0, DRILL_LIMITS.myWeekMax) });
    triggerNotify('Drill added to your week ✓', 'success');
  };
  const deleteMyDrill = async (id) => {
    try {
      await saveMyDrillData({ myDrills: myDrills.filter(d => d.id !== id), myWeekIds: currentPicks().filter(x => x !== id) });
      triggerNotify('Drill deleted', 'success');
    } catch (err) {
      console.error('Error deleting drill:', err);
      triggerNotify("Couldn't delete the drill. Check your connection and try again.", 'info');
    }
  };
  // Personal sessions use the global drills and the player's own drills only;
  // club drills stay with the club (they reach players through the weekly checklist).
  const personalSessionDrills = useMemo(() => playerDrills.library.filter(d => d.source !== 'club'), [playerDrills]);
  const currentClubDrills = useMemo(() => allClubDrills.filter(d => d.clubId === activeClubId), [allClubDrills, activeClubId]);

  const createClubDrill = async (fields) => {
    await addDoc(collection(db, 'drills'), { ...fields, clubId: activeClubId, createdBy: signedInUid, createdAt: new Date().toISOString() });
    triggerNotify('Drill added ✓', 'success');
  };
  const updateClubDrill = async (id, fields) => {
    await updateDoc(doc(db, 'drills', id), { ...fields, updatedAt: new Date().toISOString() });
    triggerNotify('Drill saved ✓', 'success');
  };
  const saveDrillAssignments = async (next) => {
    try {
      await updateDoc(doc(db, 'clubs', activeClubId), { drillAssignments: next });
      return true;
    } catch (err) {
      console.error('Error saving weekly drills:', err);
      triggerNotify("Couldn't save this week's drills. Check your connection and try again.", 'info');
      return false;
    }
  };
  const deleteClubDrill = async (id) => {
    try {
      await deleteDoc(doc(db, 'drills', id));
      // Take it off every weekly list too.
      const a = currentClub.drillAssignments || {};
      if (Object.values(a).some(list => Array.isArray(list) && list.includes(id))) {
        const next = Object.fromEntries(Object.entries(a).map(([k, list]) => [k, (list || []).filter(x => x !== id)]));
        await saveDrillAssignments(next);
      }
      triggerNotify('Drill deleted', 'success');
    } catch (err) {
      console.error('Error deleting drill:', err);
      triggerNotify("Couldn't delete the drill. Check your connection and try again.", 'info');
    }
  };
  // ---- Workload logs (Log Session, edit, delete) ------------------------------
  const myLogs = useMemo(() => globalLogs.filter(l => l.userId === currentHuman.uid), [globalLogs, currentHuman]);
  // Clubs a player may share a log with: those whose roles allow logging workload.
  const shareableClubs = userMemberships
    .filter(m => canIn(m.clubId, 'log_own_workload'))
    .map(m => clubs.find(c => c.id === m.clubId))
    .filter(Boolean)
    .map(c => ({ id: c.id, name: c.name, short: c.abbreviation || c.code || c.name }));
  const clubShortName = (id) => {
    const c = clubs.find(x => x.id === id);
    return c ? (c.abbreviation || c.code || c.name) : 'Club';
  };

  const saveLog = async (fields) => {
    if (!signedInUid) {
      triggerNotify('Sign in to log sessions.', 'info');
      return;
    }
    const nowISO = new Date().toISOString();
    const { clubId, ...details } = fields;
    if (logEditor?.log) {
      // A log's owner and club can't change (firestore.rules); only its details.
      await updateDoc(doc(db, 'logs', logEditor.log.id), { ...details, updatedAt: nowISO });
      triggerNotify('Session updated ✓', 'success');
    } else {
      await addDoc(collection(db, 'logs'), {
        userId: signedInUid,
        clubId,
        scope: clubId === PERSONAL ? 'PERSONAL' : 'CLUB',
        planId: null,
        ...details,
        createdAt: nowISO,
      });
      triggerNotify(`Logged ${details.balls} ball${details.balls === 1 ? '' : 's'} ✓`, 'success');
    }
    setLogEditor(null);
  };

  const deleteLog = async (log) => {
    if (!window.confirm(`Delete this ${log.type || 'session'} on ${log.date}? This can't be undone.`)) return;
    try {
      await deleteDoc(doc(db, 'logs', log.id));
      triggerNotify('Session deleted.', 'info');
    } catch (err) {
      console.error('Error deleting log:', err);
      triggerNotify("Couldn't delete that session. Please try again.", 'info');
    }
  };

  // ---- Session attendance (coach's register) -------------------------------
  // Each mark also saves the player's squads and name at the time, so past
  // seasons stay accurate after players move squads or leave the club.
  const attendanceDoc = (plan, userId, status, withSnapshot = true) => {
    const member = memberships.find(m => m.clubId === plan.clubId && m.userId === userId);
    const record = {
      clubId: plan.clubId,
      planId: plan.id,
      userId,
      status,
      sessionDate: plan.date || '',
      markedBy: signedInUid,
      markedAt: new Date().toISOString(),
    };
    if (withSnapshot) {
      record.squadIds = (Array.isArray(member?.squadIds) ? member.squadIds : [member?.squadIds]).filter(Boolean);
      record.userName = member?.userName || '';
    }
    return record;
  };

  // Writes with the squad/name snapshot; if the database rules don't allow those
  // fields yet (rules not redeployed), saves the mark without them.
  const writeAttendance = async (write) => {
    try {
      await write(true);
    } catch (err) {
      if (err?.code !== 'permission-denied') throw err;
      await write(false);
    }
  };

  // status null clears the mark.
  const markAttendance = async (plan, userId, status) => {
    const ref = doc(db, 'attendance', attendanceId(plan.id, userId));
    try {
      if (status) await writeAttendance(snap => setDoc(ref, attendanceDoc(plan, userId, status, snap)));
      else await deleteDoc(ref);
    } catch (err) {
      console.error('Error saving attendance:', err);
      triggerNotify("Couldn't save attendance. Check your connection and try again.", 'info');
    }
  };

  const fillAttendanceFromPoll = async (plan, entries) => {
    try {
      await writeAttendance(snap => {
        const batch = writeBatch(db);
        entries.forEach(({ userId, status }) => batch.set(doc(db, 'attendance', attendanceId(plan.id, userId)), attendanceDoc(plan, userId, status, snap)));
        return batch.commit();
      });
      triggerNotify(`Marked ${entries.length} player${entries.length === 1 ? '' : 's'} from the poll ✓`, 'success');
    } catch (err) {
      console.error('Error filling attendance:', err);
      triggerNotify("Couldn't save attendance. Check your connection and try again.", 'info');
    }
  };

  const handleCreateClub = async (e) => {
    e.preventDefault();
    if (!newClubName.trim() || !newClubCode.trim() || !newClubAbbr.trim()) return;
    
    const codeUpper = newClubCode.trim().toUpperCase();
    const abbrUpper = newClubAbbr.trim().toUpperCase();
    const activeUid = currentHuman.uid || auth.currentUser?.uid;

    try {
      const defaultSquadId = newId('squad-1');
      const defaultRoles = [
        { name: 'Admin', capabilities: ['*'] },
        { name: 'Player', capabilities: ['view_squad_schedule', 'log_own_workload'] },
        { name: 'Head Coach', capabilities: ['manage_squads', 'manage_roster', 'create_zone_plans', 'edit_zone_plans', 'view_full_schedule', 'view_squad_health_matrix', 'view_poll_results', 'mark_attendance', 'manage_drills', 'broadcast_announcements'] }
      ];

      // The invite code is reserved in club_codes/{CODE}; the rules only allow
      // creating that document if it does not exist yet, which keeps codes unique.
      const existingCode = await getDoc(doc(db, 'club_codes', codeUpper));
      if (existingCode.exists()) {
        triggerNotify('Invite code "' + codeUpper + '" is already taken. Choose another code.', 'info');
        return;
      }

      const clubDoc = doc(collection(db, 'clubs'));
      const nowISO = new Date().toISOString();
      const batch = writeBatch(db);
      batch.set(clubDoc, {
        name: newClubName.trim(),
        abbreviation: abbrUpper,
        code: codeUpper,
        customRoles: defaultRoles,
        squads: [
          { id: defaultSquadId, name: '1st XI Senior' },
          { id: newId('squad-2'), name: '2nd XI Reserves' }
        ],
        createdBy: activeUid,
        createdAt: nowISO
      });
      batch.set(doc(db, 'club_codes', codeUpper), { clubId: clubDoc.id, createdAt: nowISO });
      batch.set(doc(db, 'memberships', membershipId(clubDoc.id, activeUid)), {
        userId: activeUid,
        clubId: clubDoc.id,
        roles: ['Admin'],
        caps: ['*'],
        squadIds: [defaultSquadId],
        userName: currentHuman.name || '',
        discipline: currentHuman.discipline || '',
        createdAt: nowISO
      });
      await batch.commit();

      setActiveClubId(clubDoc.id);
      setActiveTab('allocator');
      setShowClubOnboardingModal(false);
      setNewClubName('');
      setNewClubAbbr('');
      setNewClubCode('');
      triggerNotify('Club created successfully! Assigned default role: Admin.', 'success');
    } catch (err) {
      console.error("Error creating club:", err);
      triggerNotify('Could not create the club. Please try again.', 'info');
    }
  };

  const handleJoinClub = async (e) => {
    e.preventDefault();
    setOnboardingError('');
    if (!joinClubCode.trim()) return;
    
    const targetCode = joinClubCode.trim().toUpperCase();
    const activeUid = currentHuman.uid || auth.currentUser?.uid;

    try {
      // Clubs are private to their members, so the code is resolved through
      // club_codes/{CODE}, which signed-in users may read one code at a time.
      const codeSnap = await getDoc(doc(db, 'club_codes', targetCode));
      if (!codeSnap.exists()) {
        setOnboardingError('No club found with code "' + targetCode + '". Check code and try again.');
        return;
      }
      const foundClub = { id: codeSnap.data().clubId };

      const existing = memberships.find(m => m.userId === activeUid && m.clubId === foundClub.id);
      if (existing) {
        setOnboardingError('You are already a member of this club!');
        return;
      }

      await setDoc(doc(db, 'memberships', membershipId(foundClub.id, activeUid)), {
        userId: activeUid,
        clubId: foundClub.id,
        roles: ['Player'],
        caps: JOIN_CAPS,
        squadIds: [],
        joinCode: targetCode,
        userName: currentHuman.name || '',
        discipline: currentHuman.discipline || '',
        createdAt: new Date().toISOString()
      });

      // New members join as Player. Players use the club through their
      // Training Planner (club sessions for their squads appear there); the
      // club workspace switcher only lists clubs they manage.
      setActiveClubId('club-personal');
      setActiveTab('personal-planner');
      setShowClubOnboardingModal(false);
      setJoinClubCode('');
      setOnboardingError('');
      triggerNotify('Successfully joined the club as Player! Club sessions for your squads appear in your Training Planner.', 'success');
    } catch (err) {
      console.error("Error joining club:", err);
      setOnboardingError('Failed to join club. Please try again.');
    }
  };

  const handleOpenCreateZonePlanModal = (planToEdit = null) => {
    if (planToEdit) {
      setEditingPlanId(planToEdit.id);
      setNewPlanTitle(planToEdit.title || '');
      setNewPlanDate(planToEdit.date || todayFormatted);
      setNewPlanTime(planToEdit.timeSlots?.[0]?.time || '6:00 PM - 7:30 PM');
      setNewPollEnabled(planToEdit.pollEnabled !== false);
      setNewVisibleToPlayers(planToEdit.visibleToPlayers !== false);
      setNewNetLanes(
        // A saved empty list means the coach removed every lane: keep it empty.
        Array.isArray(planToEdit.timeSlots?.[0]?.netLanes)
          ? planToEdit.timeSlots[0].netLanes.map(l => ({
              id: l.id || 'lane-' + Date.now() + '-' + Math.random(),
              name: l.name || 'Lane 1: High Pace',
              batters: typeof l.batters === 'string' ? l.batters : (Array.isArray(l.batters) ? l.batters.join(', ') : ''),
              bowlersText: typeof l.bowlersText === 'string' ? l.bowlersText : (Array.isArray(l.bowlers) ? l.bowlers.map(b => typeof b === 'object' ? `${b.userId || 'Bowler'} (${b.balls || 36}b)` : b).join(', ') : ''),
              squadIds: Array.isArray(l.squadIds) ? l.squadIds : []
            }))
          : [
              { id: 'lane-1', name: 'Lane 1: High Pace Match Sim', batters: '', bowlersText: '', squadIds: [] }
            ]
      );
      if (planToEdit.timeSlots?.[0]?.customZones && planToEdit.timeSlots[0].customZones.length > 0) {
        setNewCustomZones(planToEdit.timeSlots[0].customZones);
      } else {
        setNewCustomZones([
          { id: 'zone-2', title: 'Zone 2: Center Wicket Scenario', activityText: planToEdit.timeSlots?.[0]?.centerWicket?.title || 'T20 Death Overs Match Sim', squadIds: [] },
          { id: 'zone-3', title: 'Zone 3: Fielding & Boundary Relay', activityText: planToEdit.timeSlots?.[0]?.fieldingStation?.title || 'High-Ball & Boundary Relay Catching', squadIds: [] }
        ]);
      }
    } else {
      setEditingPlanId(null);
      setNewPlanTitle('Tuesday Night Main Squad Microcycle');
      setNewPlanDate(todayFormatted);
      setNewPlanTime('6:00 PM - 7:30 PM');
      setNewPollEnabled(true);
      setNewVisibleToPlayers(true);
      setNewNetLanes([
        { id: 'lane-1', name: 'Lane 1: High Pace Match Sim', batters: '', bowlersText: '', squadIds: [] },
        { id: 'lane-2', name: 'Lane 2: Spin & Flight Control', batters: '', bowlersText: '', squadIds: [] }
      ]);
      setNewCustomZones([
        { id: 'zone-2', title: 'Zone 2: Center Wicket Scenario', activityText: 'T20 Death Overs Match Sim', squadIds: [] },
        { id: 'zone-3', title: 'Zone 3: Fielding & Boundary Relay', activityText: 'High-Ball & Boundary Relay Catching', squadIds: [] }
      ]);
    }
    setShowCreatePlanModal(true);
  };

  const handleOpenPersonalPlanModal = (planToEdit = null) => {
    setPersonalEditor({ plan: planToEdit });
  };

  const handleSaveZonePlan = async (e) => {
    e.preventDefault();
    const updatedTimeSlots = [
      {
        id: 'slot-1',
        time: newPlanTime || '6:00 PM - 7:30 PM',
        netLanes: newNetLanes,
        customZones: newCustomZones,
        centerWicket: { title: newCustomZones[0]?.activityText || 'Match Scenario', participants: 'Assigned Squads' },
        fieldingStation: { title: newCustomZones[1]?.activityText || 'Fielding Drills', participants: 'Assigned Squads' }
      }
    ];

    try {
      if (editingPlanId) {
        const planRef = doc(db, 'zone_plans', editingPlanId);
        await updateDoc(planRef, {
          title: newPlanTitle || 'Training Night Microcycle',
          date: newPlanDate,
          pollEnabled: newPollEnabled,
          visibleToPlayers: newVisibleToPlayers,
          timeSlots: updatedTimeSlots
        });
        triggerNotify('Updated club training plan & player visibility! ✓', 'success');
      } else {
        await addDoc(collection(db, 'zone_plans'), {
          clubId: activeClubId,
          title: newPlanTitle || 'Training Night Microcycle',
          date: newPlanDate,
          pollEnabled: newPollEnabled,
          visibleToPlayers: newVisibleToPlayers,
          timeSlots: updatedTimeSlots,
          createdAt: new Date().toISOString()
        });
        triggerNotify('Published club training plan with player visibility flag! ✓', 'success');
      }
    } catch (err) {
      console.error("Error saving zone plan:", err);
    }
    setShowCreatePlanModal(false);
    setEditingPlanId(null);
  };

  // Throws on failure so the form stays open with a message.
  // `dates` has more than one entry for a weekly repeat (saved all-or-nothing).
  const savePersonalPlan = async (fields, { dates } = {}) => {
    const uid = signedInUid;
    if (!uid) throw new Error('Not signed in');
    const nowISO = new Date().toISOString();
    const withReminder = (date) => ({
      ...fields,
      date,
      reminderAt: reminderAtFor(date, fields.startTime, fields.reminderMinutes),
      reminderSent: false,
    });
    const editing = personalEditor?.plan;
    if (editing) {
      await updateDoc(doc(db, 'personal_plans', editing.id), { ...withReminder(fields.date), updatedAt: nowISO });
      triggerNotify('Session updated ✓', 'success');
    } else if (dates && dates.length > 1) {
      const seriesId = newId('series');
      const batch = writeBatch(db);
      dates.forEach(date => batch.set(doc(collection(db, 'personal_plans')), {
        userId: uid, ...withReminder(date), seriesId, scope: 'PERSONAL', createdAt: nowISO,
      }));
      await batch.commit();
      triggerNotify(`${dates.length} sessions planned ✓`, 'success');
    } else {
      await addDoc(collection(db, 'personal_plans'), { userId: uid, ...withReminder(fields.date), scope: 'PERSONAL', createdAt: nowISO });
      triggerNotify('Personal session planned ✓', 'success');
    }
    setPersonalEditor(null);
  };

  // My templates, saved on the profile (users/{uid}.sessionTemplates).
  const saveMyTemplates = async (next) => {
    if (!signedInUid) throw new Error('Not signed in');
    await updateDoc(doc(db, 'users', signedInUid), { sessionTemplates: next });
    setUserProfile(p => ({ ...p, sessionTemplates: next }));
  };
  const myTemplates = Array.isArray(userProfile?.sessionTemplates) ? userProfile.sessionTemplates : [];

  const duplicatePersonalPlan = async (plan) => {
    const date = oneWeekLater(plan.date || todayFormatted);
    try {
      await addDoc(collection(db, 'personal_plans'), {
        userId: signedInUid,
        title: plan.title || 'Personal session',
        date,
        startTime: plan.startTime || '',
        endTime: plan.endTime || '',
        time: plan.time || '',
        balls: numberOr(plan.balls, 0),
        rpe: numberOr(plan.rpe, 6),
        notes: plan.notes || '',
        activities: Array.isArray(plan.activities) ? plan.activities.filter(a => a && a.trim()) : [],
        scope: 'PERSONAL',
        createdAt: new Date().toISOString(),
      });
      triggerNotify(`Copied to ${date} ✓`, 'success');
    } catch (err) {
      console.error('Error duplicating session:', err);
      triggerNotify("Couldn't copy that session. Please try again.", 'info');
    }
  };

  const deletePersonalPlan = async (plan) => {
    if (plan.seriesId) { setSeriesDelete({ plan }); return; }
    if (!window.confirm(`Delete "${plan.title}" on ${plan.date}? This can't be undone.`)) return;
    try {
      await deleteDoc(doc(db, 'personal_plans', plan.id));
      triggerNotify('Session deleted.', 'info');
    } catch (err) {
      console.error('Error deleting session:', err);
      triggerNotify("Couldn't delete that session. Please try again.", 'info');
    }
  };

  // For a weekly series: delete just this one, or this and every later one.
  const deleteFromSeries = async (plan, andLater) => {
    const targets = andLater
      ? personalPlans.filter(p => p.seriesId === plan.seriesId && p.date >= plan.date)
      : [plan];
    try {
      const batch = writeBatch(db);
      targets.forEach(p => batch.delete(doc(db, 'personal_plans', p.id)));
      await batch.commit();
      triggerNotify(targets.length === 1 ? 'Session deleted.' : `${targets.length} sessions deleted.`, 'info');
    } catch (err) {
      console.error('Error deleting sessions:', err);
      triggerNotify("Couldn't delete those sessions. Please try again.", 'info');
    }
    setSeriesDelete(null);
  };

  // Past sessions that didn't happen: mark skipped (or undo) instead of logging.
  const setPersonalPlanSkipped = async (plan, skipped) => {
    try {
      await updateDoc(doc(db, 'personal_plans', plan.id), { status: skipped ? 'SKIPPED' : null, updatedAt: new Date().toISOString() });
      triggerNotify(skipped ? 'Marked as skipped.' : 'Skipped mark removed.', 'info');
    } catch (err) {
      console.error('Error updating session:', err);
      triggerNotify("Couldn't update that session. Please try again.", 'info');
    }
  };

  const handleSaveAnnouncement = async (e) => {
    e.preventDefault();
    if (!newAnnTitle.trim() || !newAnnMessage.trim()) return;

    try {
      await addDoc(collection(db, 'announcements'), {
        clubId: activeClubId,
        title: newAnnTitle.trim(),
        message: newAnnMessage.trim(),
        targetSquadId: newAnnTargetSquadId,
        authorName: currentHuman.name,
        createdAt: new Date().toISOString()
      });
      setNewAnnTitle('');
      setNewAnnMessage('');
      setNewAnnTargetSquadId('ALL');
      setShowAnnouncementModal(false);
      triggerNotify('Broadcast announcement published to Firestore! ✓', 'success');
    } catch (err) {
      console.error("Error publishing announcement:", err);
    }
  };

  const computeUserACWR = (userId) => {
    const userLogs = globalLogs.filter(l => l.userId === userId);
    const player = allUsers.find(u => (u.uid || u.id) === userId);
    const isSpin = (player?.discipline || '').toLowerCase().includes('spin');
    // Shared with the workload trend chart (lib/workload.js), so they always agree.
    const { ratio, acuteWorkload, chronicWorkload, acuteBalls, spikeLimit } = computeAcwr(userLogs, todayFormatted, isSpin);
    const latestSoreness = userLogs.length > 0 ? [...userLogs].sort((a,b) => String(b.date).localeCompare(String(a.date)))[0].soreness : 0;

    let status = 'Safe';
    let color = 'text-emerald-400';
    let bg = 'bg-emerald-500/10';
    let border = 'border-emerald-500/30';

    if (ratio < 0.8) {
      status = 'Underprepared';
      color = 'text-amber-400';
      bg = 'bg-amber-500/10';
      border = 'border-amber-500/30';
    } else if (ratio > spikeLimit) {
      status = 'CRITICAL SPIKE';
      color = 'text-rose-500';
      bg = 'bg-rose-500/10';
      border = 'border-rose-500/30';
    }

    return { acuteWorkload, chronicWorkload, ratio, acuteBalls, latestSoreness, status, color, bg, border, isSpin, spikeLimit };
  };

  // iPhone/iPad: how to add the app to the home screen (also required for push).
  const installHelpModal = installHelp && (
    <div
      className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-[60] flex items-end sm:items-center justify-center p-4"
      onClick={() => setInstallHelp(null)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-help-title"
        className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-4 text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <img src="/apple-touch-icon.png" alt="" className="h-11 w-11 rounded-xl" />
          <h3 id="install-help-title" className="font-extrabold text-base text-white">
            {installHelp === 'push' ? 'Install CreaseCraft to get notifications' : 'Install CreaseCraft'}
          </h3>
        </div>
        {installHelp === 'push' && (
          <p className="text-xs text-slate-300">
            On iPhone and iPad, notifications only work once CreaseCraft is added to your home screen.
          </p>
        )}
        <ol className="text-xs text-slate-300 space-y-2.5 list-decimal list-inside">
          <li>Open this page in <strong className="text-white">Safari</strong>.</li>
          <li>Tap the <strong className="text-white">Share</strong> button <span aria-hidden="true">(the square with an arrow ⬆️)</span>.</li>
          <li>Scroll down and tap <strong className="text-white">Add to Home Screen</strong>, then <strong className="text-white">Add</strong>.</li>
          <li>Open <strong className="text-white">CreaseCraft</strong> from your home screen and sign in.</li>
          {installHelp === 'push' && <li>Tap <strong className="text-white">🔔 Enable Push</strong> again and allow notifications.</li>}
        </ol>
        <button
          type="button"
          onClick={() => setInstallHelp(null)}
          className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs py-3 rounded-xl transition-all"
        >
          Got it
        </button>
      </div>
    </div>
  );

  if (!userProfile) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center items-center p-4 font-sans antialiased">
        {installHelpModal}
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6">
          <div className="text-center space-y-2">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-emerald-600 to-lime-500 flex items-center justify-center shadow-lg shadow-emerald-500/20 mx-auto text-white">
              <IconActivity />
            </div>
            <h1 className="text-2xl font-black tracking-tight bg-gradient-to-r from-white via-slate-100 to-emerald-400 bg-clip-text text-transparent">
              CREASECRAFT PRO
            </h1>
            <p className="text-xs text-slate-400">Enterprise Club & Personal Athlete Suite</p>
          </div>

          {authError && (
            <div role="alert" className="bg-rose-500/10 border border-rose-500/30 text-rose-400 p-3 rounded-xl text-xs text-center font-bold">
              ⚠️ {authError}
            </div>
          )}

          {authInfo && (
            <div role="status" className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 p-3 rounded-xl text-xs text-center font-semibold">
              ✉️ {authInfo}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1.5 rounded-xl border border-slate-800 text-xs font-bold">
            <button
              type="button"
              onClick={() => switchAuthMode('SIGNIN')}
              className={`py-2 rounded-lg transition-all ${authMode === 'SIGNIN' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'}`}
            >
              🔑 Sign In
            </button>
            <button
              type="button"
              onClick={() => switchAuthMode('SIGNUP')}
              className={`py-2 rounded-lg transition-all ${authMode === 'SIGNUP' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'}`}
            >
              📝 Register
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">

            {authMode === 'RESET' && (
              <div className="space-y-1">
                <h2 className="text-sm font-extrabold text-white">Reset your password</h2>
                <p className="text-xs text-slate-400">Enter the email you registered with and we'll send you a link to choose a new password.</p>
              </div>
            )}

            {authMode === 'SIGNUP' && (
              <div>
                <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Mitchell Starc"
                  required
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
            )}

            <div>
              <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. m.starc@cricket.au"
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            {authMode !== 'RESET' && (
              <div>
                <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
                {authMode === 'SIGNIN' && (
                  <div className="text-right mt-1.5">
                    <button
                      type="button"
                      onClick={() => switchAuthMode('RESET')}
                      className="text-[11px] text-slate-400 hover:text-emerald-400 font-bold transition-all"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 disabled:cursor-wait text-slate-950 font-extrabold text-xs py-3.5 rounded-xl transition-all shadow mt-2"
            >
              {authMode === 'RESET'
                ? (authBusy ? 'Sending…' : 'Send reset link')
                : authMode === 'SIGNIN' ? "Let's Play" : 'I Love Cricket'}
            </button>

            {authMode === 'RESET' && (
              <button
                type="button"
                onClick={() => switchAuthMode('SIGNIN')}
                className="w-full text-xs text-slate-400 hover:text-emerald-400 font-bold transition-all"
              >
                ← Back to sign in
              </button>
            )}
          </form>

          <div className="text-center pt-2 border-t border-slate-800">
            <button
              onClick={() => {
                setUserProfile({
                  uid: 'demo-starc',
                  name: 'Mitchell Starc (Demo)',
                  email: 'm.starc@cricket.au',
                  discipline: 'Fast Bowler',
                  bowlingArm: 'Left-Arm Fast'
                });
                triggerNotify('Loaded Demo Profile!', 'info');
              }}
              className="text-xs text-slate-400 hover:text-emerald-400 font-bold transition-all"
            >
              🚀 Quick Offline Demo Mode
            </button>
            {canOfferInstall && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="block mx-auto mt-3 text-xs text-emerald-400 hover:text-emerald-300 font-bold transition-all"
              >
                📲 Install CreaseCraft on this device
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans antialiased overflow-x-hidden">
      
      {/* TOP NAVIGATION BAR */}
      <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col lg:flex-row justify-between items-center gap-3">
          
          <div className="flex items-center gap-3 w-full lg:w-auto justify-between lg:justify-start">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-lime-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
                <IconActivity />
              </div>
              <div>
                <span className="text-lg font-bold tracking-tight bg-gradient-to-r from-white via-slate-100 to-emerald-400 bg-clip-text text-transparent">
                  CREASECRAFT PRO
                </span>
                <p className="text-[10px] text-slate-400">Enterprise Club & Personal Athlete Suite</p>
              </div>
            </div>
          </div>

          {/* Right actions container with flex-wrap enabled for mobile screens */}
          <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2.5 w-full lg:w-auto">
            
            {clubViewClubs.length > 0 && (
              <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-xl text-xs">
                <span className="text-[10px] text-slate-400 font-bold uppercase">MANAGING:</span>
                <select
                  value={activeClubId}
                  onChange={(e) => {
                    setActiveClubId(e.target.value);
                    if (e.target.value !== 'club-personal') {
                      setActiveTab(firstClubTab(e.target.value));
                    } else {
                      setActiveTab('dashboard');
                    }
                    triggerNotify('Switched management workspace context.', 'info');
                  }}
                  className="bg-slate-900 text-emerald-400 font-extrabold focus:outline-none cursor-pointer"
                >
                  <option value="club-personal">Personal Mode</option>
                  {clubViewClubs.map(c => (
                    <option key={c.id} value={c.id}>{c.name} ({c.abbreviation || c.code})</option>
                  ))}
                </select>
              </div>
            )}

            <button
              onClick={() => {
                setShowClubOnboardingModal(true);
                setOnboardingError('');
              }}
              className="bg-slate-950 hover:bg-slate-800 text-emerald-400 border border-slate-800 font-bold px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition-all text-xs shadow"
            >
              <IconPlus /> Create / Join Club
            </button>

            {canOfferInstall && (
              <button
                onClick={handleInstallClick}
                className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition-all text-xs shadow"
              >
                📲 Install App
              </button>
            )}

            <button
              onClick={requestPushNotifications}
              className="bg-slate-950 hover:bg-slate-800 text-indigo-400 border border-slate-800 font-bold px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition-all text-xs shadow"
            >
              🔔 Enable Push
            </button>

            <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 px-3 py-1 rounded-xl text-xs">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <button
                type="button"
                onClick={() => setShowProfile(true)}
                title="Edit your profile"
                className="text-left font-bold text-slate-100 hover:text-emerald-300 block text-[11px]"
              >
                {currentHuman.name}
              </button>
              <button
                onClick={handleSignOut}
                className="ml-2 text-[10px] text-slate-400 hover:text-rose-400 font-bold bg-slate-950 px-2 py-0.5 rounded border border-slate-800"
              >
                Sign Out
              </button>
            </div>
          </div>

        </div>
      </header>

      {installHelpModal}

      {personalEditor && (
        <PersonalSessionModal
          plan={personalEditor.plan}
          profile={currentHuman}
          drills={personalSessionDrills}
          logs={myLogs}
          isSpin={computeUserACWR(currentHuman.uid).isSpin}
          today={todayFormatted}
          pushEnabled={!!userProfile?.fcmPushEnabled}
          myTemplates={myTemplates}
          onSaveTemplate={(tpl) => saveMyTemplates([...myTemplates, tpl])}
          onDeleteTemplate={(id) => saveMyTemplates(myTemplates.filter(t => t.id !== id))}
          onSave={savePersonalPlan}
          onClose={() => setPersonalEditor(null)}
        />
      )}

      {seriesDelete && (() => {
        const plan = seriesDelete.plan;
        const later = personalPlans.filter(p => p.seriesId === plan.seriesId && p.date >= plan.date).length;
        return (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-end sm:items-center justify-center p-4" onClick={() => setSeriesDelete(null)}>
            <div role="dialog" aria-modal="true" aria-labelledby="series-delete-title" className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-3" onClick={(e) => e.stopPropagation()}>
              <h3 id="series-delete-title" className="font-extrabold text-base text-white">Delete repeating session</h3>
              <p className="text-xs text-slate-300">"{plan.title}" on {plan.date} is part of a weekly series.</p>
              <button type="button" onClick={() => deleteFromSeries(plan, false)} className="w-full bg-slate-950 hover:bg-slate-800 text-slate-100 border border-slate-700 font-bold text-xs py-3 rounded-xl">Delete only this session</button>
              <button type="button" onClick={() => deleteFromSeries(plan, true)} className="w-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/40 font-bold text-xs py-3 rounded-xl">Delete this and later sessions ({later})</button>
              <button type="button" onClick={() => setSeriesDelete(null)} className="w-full text-xs font-bold text-slate-400 hover:text-white py-2">Cancel</button>
            </div>
          </div>
        );
      })()}

      {logEditor && (
        <LogSessionModal
          log={logEditor.log}
          clubs={shareableClubs}
          today={todayFormatted}
          onSave={saveLog}
          onClose={() => setLogEditor(null)}
        />
      )}

      {showProfile && (
        <ProfileModal profile={currentHuman} onSave={saveProfile} onClose={() => setShowProfile(false)} />
      )}

      {notification && (
        <div className="fixed bottom-6 right-6 z-50">
          <div className="p-4 rounded-xl shadow-2xl border flex items-center gap-3 bg-slate-900 border-emerald-500/40 text-slate-100">
            <IconCheckCircle />
            <span className="text-xs font-semibold">{notification.msg}</span>
          </div>
        </div>
      )}

      <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        
        {/* CONTEXTUAL NAVIGATION TABS */}
        <div className="flex border-b border-slate-800 mb-6 overflow-x-auto">
          {isPersonalWorkspace ? (
            <>
              <button
                onClick={() => setActiveTab('dashboard')}
                className={`flex items-center gap-2 px-5 py-3 border-b-2 font-bold text-xs transition-all ${
                  activeTab === 'dashboard' ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5' : 'border-transparent text-slate-400'
                }`}
              >
                <IconActivity /> Personal ACWR Analytics
              </button>

              <button
                onClick={() => setActiveTab('personal-planner')}
                className={`flex items-center gap-2 px-5 py-3 border-b-2 font-bold text-xs transition-all ${
                  activeTab === 'personal-planner' ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5' : 'border-transparent text-slate-400'
                }`}
              >
                <IconUser /> Training Planner
              </button>

              <button
                onClick={() => setActiveTab('my-drills')}
                className={`flex items-center gap-2 px-5 py-3 border-b-2 font-bold text-xs transition-all ${
                  activeTab === 'my-drills' ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5' : 'border-transparent text-slate-400'
                }`}
              >
                🏋️ Drills
              </button>

              <button
                onClick={handleOpenAnnouncementsTab}
                className={`flex items-center gap-2 px-5 py-3 border-b-2 font-bold text-xs transition-all relative ${
                  activeTab === 'announcements' ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5' : 'border-transparent text-slate-400'
                }`}
              >
                <IconMegaphone /> Announcements & Notices
                {unreadAnnouncementsCount > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 text-[9px] font-black bg-rose-500 text-white rounded-full animate-pulse">
                    {unreadAnnouncementsCount}
                  </span>
                )}
              </button>
            </>
          ) : (
            <>
              {can('view_squad_health_matrix') && (
                <button
                  onClick={() => setActiveTab('matrix')}
                  className={`flex items-center gap-2 px-5 py-3 border-b-2 font-bold text-xs transition-all ${
                    activeTab === 'matrix' ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5' : 'border-transparent text-slate-400'
                  }`}
                >
                  <IconActivity /> Squad Health Matrix
                </button>
              )}

              {PLANNER_CAPS.some(can) && (
                <button
                  onClick={() => setActiveTab('allocator')}
                  className={`flex items-center gap-2 px-5 py-3 border-b-2 font-bold text-xs transition-all ${
                    activeTab === 'allocator' ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5' : 'border-transparent text-slate-400'
                  }`}
                >
                  <IconGrid /> Club Training Planner
                </button>
              )}

              {ROSTER_TAB_CAPS.some(can) && (
                <button
                  onClick={() => setActiveTab('roster')}
                  className={`flex items-center gap-2 px-5 py-3 border-b-2 font-bold text-xs transition-all ${
                    activeTab === 'roster' ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5' : 'border-transparent text-slate-400'
                  }`}
                >
                  <IconUsers /> Club Roster & Capability Matrix
                </button>
              )}

              {can('manage_drills') && (
                <button
                  onClick={() => setActiveTab('drills')}
                  className={`flex items-center gap-2 px-5 py-3 border-b-2 font-bold text-xs transition-all ${
                    activeTab === 'drills' ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5' : 'border-transparent text-slate-400'
                  }`}
                >
                  🏋️ Drills Library
                </button>
              )}

              <button
                onClick={handleOpenAnnouncementsTab}
                className={`flex items-center gap-2 px-5 py-3 border-b-2 font-bold text-xs transition-all relative ${
                  activeTab === 'announcements' ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5' : 'border-transparent text-slate-400'
                }`}
              >
                <IconMegaphone /> Announcements & Notices
                {unreadAnnouncementsCount > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 text-[9px] font-black bg-rose-500 text-white rounded-full animate-pulse">
                    {unreadAnnouncementsCount}
                  </span>
                )}
              </button>
            </>
          )}
        </div>

        {/* TAB 1: PERSONAL ACWR ANALYTICS */}
        {isPersonalWorkspace && activeTab === 'dashboard' && (
          <div className="space-y-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-extrabold text-white">{currentHuman.name}</h2>
                </div>
                <p className="text-xs text-slate-400 mt-1" data-testid="profile-summary">
                  {profileSummary(currentHuman) || 'Athlete Suite'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => setShowProfile(true)}
                  className="bg-slate-950 hover:bg-slate-800 text-emerald-400 border border-slate-800 font-bold text-xs px-4 py-2.5 rounded-xl transition-all"
                >
                  ✏️ Edit Profile
                </button>
                <button
                  onClick={() => setLogEditor({ log: null })}
                  className="bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs px-4 py-2.5 rounded-xl transition-all shadow"
                >
                  + Log Session
                </button>
                <button
                  onClick={() => {
                    setActiveTab('personal-planner');
                    handleOpenPersonalPlanModal();
                  }}
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs px-4 py-2.5 rounded-xl transition-all shadow flex items-center gap-1.5"
                >
                  <IconPlus /> Plan Personal Session
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between relative overflow-hidden">
                <h3 className="font-bold text-sm text-slate-300">Unified ACWR Risk Meter</h3>
                
                <div className="flex flex-col items-center justify-center my-6">
                  <div className="relative flex items-center justify-center h-40 w-44">
                    <svg className="absolute inset-0 w-full h-full transform -rotate-90">
                      <circle cx="88" cy="88" r="70" stroke="#1e293b" strokeWidth="12" fill="none" />
                      <circle
                        cx="88" cy="88" r="70"
                        stroke={computeUserACWR(currentHuman.uid).ratio > computeUserACWR(currentHuman.uid).spikeLimit ? '#f43f5e' : computeUserACWR(currentHuman.uid).ratio < 0.8 ? '#f59e0b' : '#10b981'}
                        strokeWidth="12" fill="none" strokeDasharray={440}
                        strokeDashoffset={440 - (440 * Math.min(2.0, computeUserACWR(currentHuman.uid).ratio)) / 2}
                        strokeLinecap="round" className="transition-all duration-1000"
                      />
                    </svg>
                    <div className="text-center z-10">
                      <span className="text-3xl font-black text-white">{computeUserACWR(currentHuman.uid).ratio}</span>
                      <span className="text-[9px] uppercase font-bold tracking-wider text-slate-400 block">ACW Ratio</span>
                    </div>
                  </div>

                  <span className={`px-3 py-1 rounded-full text-xs font-bold border ${computeUserACWR(currentHuman.uid).color} ${computeUserACWR(currentHuman.uid).bg} ${computeUserACWR(currentHuman.uid).border}`}>
                    {computeUserACWR(currentHuman.uid).status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-center text-xs pt-3 border-t border-slate-800">
                  <div className="bg-slate-950 p-2 rounded-xl">
                    <span className="text-[10px] text-slate-400 block">Acute (7d Balls)</span>
                    <span className="font-bold text-emerald-400 text-sm">{computeUserACWR(currentHuman.uid).acuteBalls}</span>
                  </div>
                  <div className="bg-slate-950 p-2 rounded-xl">
                    <span className="text-[10px] text-slate-400 block">Latest Soreness</span>
                    <span className="font-bold text-slate-200 text-sm">{computeUserACWR(currentHuman.uid).latestSoreness}/10</span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                <h3 className="font-bold text-sm text-slate-200">Physio & Conditioning Guidance</h3>
                <div className={`p-4 rounded-xl border text-xs leading-relaxed ${computeUserACWR(currentHuman.uid).bg} ${computeUserACWR(currentHuman.uid).border}`}>
                  <p className={`font-bold mb-1 ${computeUserACWR(currentHuman.uid).color}`}>
                    Current Workload Ratio: {computeUserACWR(currentHuman.uid).ratio}
                  </p>
                  <p className="text-slate-300">
                    {computeUserACWR(currentHuman.uid).ratio > computeUserACWR(currentHuman.uid).spikeLimit
                      ? "CRITICAL SPIKE WARNING: Workload exceeds safe limits! De-load recommended."
                      : "Your acute workload is safely balanced with your chronic baseline. You are clear for high-intensity spells."
                    }
                  </p>
                </div>

                <WorkloadHistory
                  logs={myLogs}
                  clubNameById={clubShortName}
                  onAdd={() => setLogEditor({ log: null })}
                  onEdit={(log) => setLogEditor({ log })}
                  onDelete={deleteLog}
                />
              </div>
            </div>

            <WorkloadTrend
              logs={myLogs}
              today={todayFormatted}
              isSpin={computeUserACWR(currentHuman.uid).isSpin}
            />
          </div>
        )}

        {/* TAB 2: UNIFIED TRAINING PLANNER */}
        {isPersonalWorkspace && activeTab === 'my-drills' && (
          <PlayerDrillsLibrary
            library={playerDrills.library}
            setByCoach={playerDrills.setByCoach}
            pickedIds={playerDrills.pickedIds}
            myDrillCount={myDrills.length}
            onTogglePick={toggleMyWeekDrill}
            onSaveMine={saveMyDrill}
            onDeleteMine={deleteMyDrill}
          />
        )}

        {isPersonalWorkspace && activeTab === 'personal-planner' && (
          <div className="space-y-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
                  <IconUser /> Training Planner & Club Schedule Hub
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Manage your personal workouts and view assigned club training sessions in one unified feed.
                </p>
                {(() => {
                  // Per club: the current season (or the most recent one in the
                  // off-season); all time if the club has no seasons.
                  const stats = userMemberships
                    .map(m => {
                      const club = clubs.find(c => c.id === m.clubId);
                      if (!club) return null;
                      const season = defaultSeason(club.seasons, todayFormatted);
                      const period = season ? { from: season.startDate, to: season.endDate, planDates } : { planDates };
                      const everMarked = ownAttendance(attendanceRecords, currentHuman.uid, club.id, { planDates }).marked;
                      return { club, season, everMarked, ...ownAttendance(attendanceRecords, currentHuman.uid, club.id, period) };
                    })
                    .filter(x => x && x.everMarked > 0);
                  if (stats.length === 0) return null;
                  return (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {stats.map(x => (
                        <span key={x.club.id} data-testid={`own-attendance-${x.club.abbreviation || x.club.name}`} className="text-[11px] font-bold text-sky-200 bg-sky-500/10 border border-sky-500/30 px-2.5 py-1 rounded-lg">
                          {x.club.abbreviation || x.club.name}{x.season ? ` · ${x.season.name}` : ''} attendance:{' '}
                          {x.marked > 0
                            ? `${x.percent}% (${x.present} of ${x.marked} session${x.marked === 1 ? '' : 's'})`
                            : 'no sessions recorded yet'}
                        </span>
                      ))}
                    </div>
                  );
                })()}
              </div>
              <button
                onClick={() => handleOpenPersonalPlanModal()}
                className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs px-4 py-2.5 rounded-xl transition-all shadow flex items-center gap-1.5"
              >
                <IconPlus /> Plan Personal Session
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              <div className="lg:col-span-2 space-y-4">
                
                {/* FILTER CONTROLS BAR: Radio Filters + Date Jumper */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3 text-xs">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <span className="font-bold text-slate-200">
                      Training Sessions Found ({unifiedTrainingFeed.length})
                    </span>

                    {/* CALENDAR DATE JUMPER */}
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400 font-semibold">📅 Jump to Date:</span>
                      <input
                        type="date"
                        value={unifiedDateJump}
                        onChange={(e) => {
                          setUnifiedDateJump(e.target.value);
                          setTrainingFeedPage(1);
                        }}
                        className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                      />
                      {unifiedDateJump && (
                        <button
                          onClick={() => { setUnifiedDateJump(''); setTrainingFeedPage(1); }}
                          className="bg-slate-950 hover:bg-slate-800 text-emerald-400 border border-slate-800 px-3 py-1.5 rounded-xl font-bold"
                        >
                          Show All
                        </button>
                      )}
                    </div>
                  </div>

                  {/* RADIO BUTTON FILTERS */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
                    <span className="text-slate-400 font-semibold mr-2">Filter By:</span>
                    
                    <label className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border cursor-pointer transition-all ${trainingFilterType === 'ALL' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 font-bold' : 'bg-slate-950 text-slate-300 border-slate-800'}`}>
                      <input
                        type="radio"
                        name="trainingFilter"
                        checked={trainingFilterType === 'ALL'}
                        onChange={() => { setTrainingFilterType('ALL'); setTrainingFeedPage(1); }}
                        className="accent-emerald-500"
                      />
                      All
                    </label>

                    <label className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border cursor-pointer transition-all ${trainingFilterType === 'PERSONAL' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 font-bold' : 'bg-slate-950 text-slate-300 border-slate-800'}`}>
                      <input
                        type="radio"
                        name="trainingFilter"
                        checked={trainingFilterType === 'PERSONAL'}
                        onChange={() => { setTrainingFilterType('PERSONAL'); setTrainingFeedPage(1); }}
                        className="accent-emerald-500"
                      />
                      Personal
                    </label>

                    {userMemberships.map(m => {
                      const c = clubs.find(cl => cl.id === m.clubId);
                      if (!c) return null;
                      const isSelected = trainingFilterType === c.id;
                      return (
                        <label key={c.id} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border cursor-pointer transition-all ${isSelected ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 font-bold' : 'bg-slate-950 text-slate-300 border-slate-800'}`}>
                          <input
                            type="radio"
                            name="trainingFilter"
                            checked={isSelected}
                            onChange={() => { setTrainingFilterType(c.id); setTrainingFeedPage(1); }}
                            className="accent-emerald-500"
                          />
                          {c.abbreviation || c.code || c.name}
                        </label>
                      );
                    })}
                  </div>
                </div>

                {unifiedTrainingFeed.length === 0 ? (
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-3">
                    <div className="h-12 w-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto text-xl">
                      🏏
                    </div>
                    <h4 className="font-bold text-sm text-white">No Training Sessions Found</h4>
                    <p className="text-xs text-slate-400 max-w-md mx-auto">
                      {unifiedDateJump ? `No sessions found for date ${unifiedDateJump}.` : "No sessions available for the selected filter."}
                    </p>
                    {unifiedDateJump && (
                      <button
                        onClick={() => setUnifiedDateJump('')}
                        className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs px-4 py-2 rounded-xl transition-all inline-flex items-center gap-1.5"
                      >
                        Clear Date Filter
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {paginatedUnifiedFeed.map(item => {
                      const isPersonal = item.sourceType === 'PERSONAL';
                      const isPastPlan = item.date < todayFormatted;
                      const isVerified = globalLogs.some(l => l.planId === item.id && l.userId === currentHuman.uid);
                      const isExpanded = !!expandedUnifiedSessionIds[item.id];

                      const slot = item.timeSlots?.[0];
                      const availableSquads = clubs.find(c => c.id === item.clubId)?.squads || [];
                      // Club sessions show only my part: zones and lanes assigned to
                      // my squads, and lanes naming me. Unassigned activities are not shown.
                      const myPart = isPersonal ? null : getMyPartOfPlan(item, mySquadsAndName(item.clubId));
                      const myCustomZones = myPart ? myPart.zones : (slot?.customZones || []);
                      const myNetLanes = myPart ? myPart.lanes : (slot?.netLanes || []);
                      const squadNameById = (id) => availableSquads.find(sq => sq.id === id)?.name || 'Squad';
                      const sessionPollResponses = pollResponses.filter(pr => pr.planId === item.id);
                      const attendingCount = sessionPollResponses.filter(pr => pr.status === 'ATTENDING').length;
                      const declinedCount = sessionPollResponses.filter(pr => pr.status === 'DECLINED').length;
                      const maybeCount = sessionPollResponses.filter(pr => pr.status === 'MAYBE').length;
                      const activeUserUid = currentHuman.uid || auth.currentUser?.uid;
                      const myPollResponse = sessionPollResponses.find(pr => pr.userId === activeUserUid);
                      const isPollClosed = item.date < todayFormatted;

                      return (
                        <div 
                          key={item.id} 
                          className={`border rounded-2xl p-4 transition-all ${
                            isPastPlan 
                              ? 'bg-slate-900/60 border-slate-800/80 text-slate-400' 
                              : 'bg-slate-900 border-slate-800 text-slate-100'
                          }`}
                        >
                          {/* COLLAPSIBLE HEADER (Date is BIGGER and BOLDER) */}
                          <div 
                            onClick={() => setExpandedUnifiedSessionIds(prev => ({ ...prev, [item.id]: !prev[item.id] }))}
                            className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 cursor-pointer select-none"
                          >
                            <div className="flex items-center gap-3">
                              <span className={`text-xs font-bold px-2 py-0.5 rounded border ${isPastPlan ? 'bg-slate-800 text-slate-500 border-slate-700' : item.badgeColor}`}>
                                {isPersonal ? '👤 Personal' : `🏏 ${item.tagLabel}`}
                              </span>
                              <div>
                                <h3 className={`font-black text-base tracking-tight ${isPastPlan ? 'text-slate-300' : 'text-white'}`}>
                                  📅 {item.date}
                                </h3>
                                <h4 className={`font-semibold text-xs mt-0.5 ${isPastPlan ? 'text-slate-400' : 'text-slate-200'}`}>
                                  {item.title} — <span className="text-slate-400">⏰ {isPersonal ? item.time : (slot?.time || '6:00 PM - 7:30 PM')}</span>
                                </h4>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 ml-auto sm:ml-0">
                              <span className={`text-xs font-semibold px-2.5 py-1 rounded-lg ${isPastPlan ? 'bg-slate-800/60 text-slate-400' : 'bg-slate-950 text-slate-300 border border-slate-800'}`}>
                                {isExpanded ? '▲ Collapse' : '▼ Expand'}
                              </span>
                            </div>
                          </div>

                          {/* COLLAPSIBLE BODY CONTENT */}
                          {isExpanded && (
                            <div className="space-y-4 pt-4 mt-3 border-t border-slate-800/80 animate-fadeIn">
                              {isPersonal ? (
                                <>
                                  <div className="flex flex-wrap items-center gap-2 justify-end">
                                    {item.status === 'SKIPPED' && (
                                      <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-300 bg-slate-800 border border-slate-700">⏭ Skipped</span>
                                    )}
                                    {item.seriesId && (
                                      <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-300 bg-slate-950 border border-slate-800">🔁 Weekly</span>
                                    )}
                                    {item.reminderAt && !isPastPlan && (
                                      <span title="A push reminder is set" className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-300 bg-slate-950 border border-slate-800">⏰ Reminder</span>
                                    )}
                                    <button
                                      onClick={(e) => { e.stopPropagation(); handleOpenPersonalPlanModal(item); }}
                                      className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all bg-slate-950 hover:bg-slate-800 text-emerald-400 border border-slate-800"
                                    >
                                      ✏️ Edit
                                    </button>
                                    <button
                                      onClick={(e) => { e.stopPropagation(); duplicatePersonalPlan(item); }}
                                      title="Copy this session to the same day next week"
                                      className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all bg-slate-950 hover:bg-slate-800 text-indigo-300 border border-slate-800"
                                    >
                                      📋 Copy to next week
                                    </button>
                                    <button
                                      onClick={(e) => { e.stopPropagation(); deletePersonalPlan(item); }}
                                      className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all bg-slate-950 hover:bg-rose-950/40 text-rose-400 border border-slate-800"
                                    >
                                      Delete
                                    </button>
                                    {isPastPlan && !isVerified && item.status !== 'SKIPPED' && (
                                      <button
                                        onClick={(e) => { e.stopPropagation(); setPersonalPlanSkipped(item, true); }}
                                        className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800"
                                      >
                                        ✕ Skipped
                                      </button>
                                    )}
                                    {item.status === 'SKIPPED' && (
                                      <button
                                        onClick={(e) => { e.stopPropagation(); setPersonalPlanSkipped(item, false); }}
                                        className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800"
                                      >
                                        Undo skip
                                      </button>
                                    )}
                                    {isPastPlan && item.status !== 'SKIPPED' && (
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (!isVerified) {
                                            const plannedBalls = numberOr(item.balls, 0);
                                            const plannedRpe = numberOr(item.rpe, 6);
                                            setCompletionTarget({ planId: item.id, id: item.id, date: item.date, title: item.title, balls: plannedBalls, rpe: plannedRpe });
                                            setActualBalls(plannedBalls);
                                            setActualRPE(plannedRpe);
                                          }
                                        }}
                                        disabled={isVerified}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                                          isVerified ? 'bg-slate-800 text-slate-500 cursor-default' : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                                        }`}
                                      >
                                        {isVerified ? '✓ Done & logged' : '✓ Done — log it'}
                                      </button>
                                    )}
                                  </div>

                                  <div className="grid grid-cols-2 gap-3 text-xs">
                                    <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Target Volume</span>
                                      <span className="font-bold text-emerald-400 text-sm">{item.balls || 36} Deliveries</span>
                                    </div>
                                    <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Target Effort (RPE)</span>
                                      <span className="font-bold text-amber-400 text-sm">RPE {item.rpe || 7} / 10</span>
                                    </div>
                                  </div>

                                  {item.activities && item.activities.some(a => a && a.trim() !== '') && (
                                    <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-1.5">
                                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Planned Session Activities</span>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                        {item.activities.map((act, i) => act && act.trim() ? (
                                          <div key={i} className="flex items-center gap-2 bg-slate-900/80 px-2.5 py-1.5 rounded-lg border border-slate-800/80">
                                            <span className="text-[10px] font-extrabold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                                              {i + 1}
                                            </span>
                                            <span className="text-slate-200 text-[11px] truncate">{act}</span>
                                          </div>
                                        ) : null)}
                                      </div>
                                    </div>
                                  )}
                                </>
                              ) : (
                                <>
                                  {/* CLUB SESSION DETAILS */}
                                  {item.date <= todayFormatted && (() => {
                                    const myRecord = attendanceRecords.find(r => r.planId === item.id && r.userId === currentHuman.uid);
                                    return (
                                      <div className={`text-xs font-bold px-3 py-2 rounded-xl border ${
                                        myRecord?.status === 'PRESENT' ? 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10'
                                          : myRecord?.status === 'ABSENT' ? 'text-rose-300 border-rose-500/30 bg-rose-500/10'
                                          : 'text-slate-400 border-slate-800 bg-slate-950'
                                      }`}>
                                        Your attendance: {myRecord?.status === 'PRESENT' ? '✓ Present' : myRecord?.status === 'ABSENT' ? '✕ Absent' : 'Not recorded yet'}
                                      </div>
                                    );
                                  })()}
                                  {item.pollEnabled !== false && (
                                    <div className="bg-slate-950 p-4 rounded-xl border border-emerald-500/30 space-y-3">
                                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                                        <div>
                                          <span className="font-extrabold text-xs text-emerald-400 block">📊 Session Attendance Poll</span>
                                          <p className="text-[11px] text-slate-400">
                                            {isPollClosed ? "🔒 Poll Closed (Session Date Passed)" : "Please confirm your availability for this training session."}
                                          </p>
                                        </div>
                                        {canIn(item.clubId, 'view_poll_results') && (
                                          <div className="flex items-center gap-2 text-[11px]">
                                            <span className="bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded font-bold">✓ Attending: {attendingCount}</span>
                                            <span className="bg-rose-500/20 text-rose-300 px-2 py-0.5 rounded font-bold">✕ Declined: {declinedCount}</span>
                                            <span className="bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded font-bold">? Maybe: {maybeCount}</span>
                                          </div>
                                        )}
                                      </div>

                                      <div className="flex flex-wrap items-center gap-2 pt-1">
                                        <button
                                          type="button"
                                          disabled={isPollClosed}
                                          onClick={async (e) => {
                                            e.stopPropagation();
                                            if (isPollClosed) return;
                                            if (myPollResponse) {
                                              await updateDoc(doc(db, 'poll_responses', myPollResponse.id), { status: 'ATTENDING', updatedAt: new Date().toISOString() });
                                            } else {
                                              await addDoc(collection(db, 'poll_responses'), {
                                                planId: item.id,
                                                clubId: item.clubId,
                                                userId: activeUserUid,
                                                userName: currentHuman.name,
                                                status: 'ATTENDING',
                                                updatedAt: new Date().toISOString()
                                              });
                                            }
                                            triggerNotify('Attendance marked as Attending! ✓', 'success');
                                          }}
                                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                                            isPollClosed 
                                              ? 'bg-slate-900 text-slate-600 border-slate-800 cursor-not-allowed opacity-60' 
                                              : myPollResponse?.status === 'ATTENDING' 
                                                ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow' 
                                                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                                          }`}
                                        >
                                          ✓ Attending
                                        </button>

                                        <button
                                          type="button"
                                          disabled={isPollClosed}
                                          onClick={async (e) => {
                                            e.stopPropagation();
                                            if (isPollClosed) return;
                                            if (myPollResponse) {
                                              await updateDoc(doc(db, 'poll_responses', myPollResponse.id), { status: 'DECLINED', updatedAt: new Date().toISOString() });
                                            } else {
                                              await addDoc(collection(db, 'poll_responses'), {
                                                planId: item.id,
                                                clubId: item.clubId,
                                                userId: activeUserUid,
                                                userName: currentHuman.name,
                                                status: 'DECLINED',
                                                updatedAt: new Date().toISOString()
                                              });
                                            }
                                            triggerNotify('Attendance marked as Declined.', 'info');
                                          }}
                                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                                            isPollClosed 
                                              ? 'bg-slate-900 text-slate-600 border-slate-800 cursor-not-allowed opacity-60' 
                                              : myPollResponse?.status === 'DECLINED' 
                                                ? 'bg-rose-500 text-white border-rose-400 shadow' 
                                                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                                          }`}
                                        >
                                          ✕ Declined
                                        </button>

                                        <button
                                          type="button"
                                          disabled={isPollClosed}
                                          onClick={async (e) => {
                                            e.stopPropagation();
                                            if (isPollClosed) return;
                                            if (myPollResponse) {
                                              await updateDoc(doc(db, 'poll_responses', myPollResponse.id), { status: 'MAYBE', updatedAt: new Date().toISOString() });
                                            } else {
                                              await addDoc(collection(db, 'poll_responses'), {
                                                planId: item.id,
                                                clubId: item.clubId,
                                                userId: activeUserUid,
                                                userName: currentHuman.name,
                                                status: 'MAYBE',
                                                updatedAt: new Date().toISOString()
                                              });
                                            }
                                            triggerNotify('Attendance marked as Maybe.', 'info');
                                          }}
                                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                                            isPollClosed 
                                              ? 'bg-slate-900 text-slate-600 border-slate-800 cursor-not-allowed opacity-60' 
                                              : myPollResponse?.status === 'MAYBE' 
                                                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow' 
                                                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                                          }`}
                                        >
                                          ? Maybe
                                        </button>
                                      </div>
                                    </div>
                                  )}

                                  {myPart && myPart.hiddenCount > 0 && (
                                    <p className="text-[11px] text-slate-400">
                                      Showing your part of this session. Other zones and net lanes are hidden.
                                    </p>
                                  )}

                                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
                                    {myNetLanes.length > 0 && (
                                      <div className="bg-slate-950 p-3.5 rounded-xl border border-emerald-500/30 space-y-2">
                                        <span className="font-extrabold text-xs text-emerald-400 block border-b border-slate-800 pb-1">
                                          🏏 Net Lanes & Allocation
                                        </span>
                                        <div className="space-y-2">
                                          {myNetLanes.map((lane, idx) => (
                                            <div key={lane.id || idx} className="bg-slate-900 p-2 rounded border border-slate-800 text-[11px] space-y-1">
                                              <span className="font-bold text-slate-200 block text-emerald-300">{lane.name}</span>
                                              {Array.isArray(lane.squadIds) && lane.squadIds.length > 0 && (
                                                <span className="text-[10px] text-indigo-300 block">For: {lane.squadIds.map(squadNameById).join(', ')}</span>
                                              )}
                                              <div className="text-slate-400">
                                                <span>Batters: <strong className="text-slate-200">{(typeof lane.batters === 'string' && lane.batters.trim()) || 'Unassigned'}</strong></span>
                                              </div>
                                              <div className="text-slate-400">
                                                <span>Bowlers: <strong className="text-emerald-400">{(typeof lane.bowlersText === 'string' && lane.bowlersText.trim()) || 'Unassigned'}</strong></span>
                                              </div>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                    {myCustomZones.map((zone, zIdx) => (
                                      <div key={zone.id || zIdx} className="bg-slate-950 p-3.5 rounded-xl border border-indigo-500/30 space-y-2">
                                        <span className="font-extrabold text-xs text-indigo-400 block border-b border-slate-800 pb-1">
                                          🏟️ {zone.title || `Zone ${zIdx + 2}`}
                                        </span>
                                        {Array.isArray(zone.squadIds) && zone.squadIds.length > 0 && (
                                          <span className="text-[10px] text-indigo-300 block">
                                            For: {zone.squadIds.map(squadNameById).join(', ')}
                                          </span>
                                        )}
                                        <div className="bg-slate-900 p-2 rounded border border-slate-800 text-[11px] space-y-1">
                                          <span className="text-slate-200 font-semibold block">
                                            {zone.activityText || 'No activity specified'}
                                          </span>
                                        </div>
                                      </div>
                                    ))}

                                    {myNetLanes.length === 0 && myCustomZones.length === 0 && (
                                      <span className="text-[11px] text-slate-500 italic block">No zones or net lanes configured</span>
                                    )}
                                  </div>

                                  {!canIn(item.clubId, 'log_own_workload') ? null : isPastPlan ? (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (!isVerified) {
                                          setCompletionTarget({
                                            planId: item.id,
                                            id: item.id,
                                            date: item.date,
                                            clubId: item.clubId,
                                            title: item.title,
                                            balls: 36,
                                            rpe: 8
                                          });
                                          setActualBalls(36);
                                          setActualRPE(8);
                                        }
                                      }}
                                      disabled={isVerified}
                                      className={`w-full font-extrabold text-xs py-2.5 rounded-xl transition-all shadow ${
                                        isVerified 
                                          ? 'bg-slate-800 text-slate-500 cursor-default' 
                                          : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                                      }`}
                                    >
                                      {isVerified ? '✓ Verified & Logged' : 'Complete & Verify Actual Deliveries ✓'}
                                    </button>
                                  ) : (
                                    <div className="w-full bg-slate-950 border border-slate-800 text-slate-400 text-center py-2.5 rounded-xl text-xs font-semibold">
                                      📅 Upcoming Session (Verification unlocks on session date)
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* PAGINATION CONTROLS */}
                    {unifiedTrainingFeed.length > ITEMS_PER_PAGE && (
                      <div className="flex justify-between items-center bg-slate-900 border border-slate-800 p-3 rounded-xl text-xs">
                        <span className="text-slate-400 font-semibold">
                          Showing page {trainingFeedPage} of {Math.ceil(unifiedTrainingFeed.length / ITEMS_PER_PAGE)}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setTrainingFeedPage(p => Math.max(1, p - 1))}
                            disabled={trainingFeedPage === 1}
                            className={`px-3 py-1.5 rounded-lg font-bold border transition-all ${
                              trainingFeedPage === 1 ? 'bg-slate-950 text-slate-600 border-slate-800 cursor-not-allowed' : 'bg-slate-950 text-slate-200 border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            ← Previous
                          </button>
                          <button
                            onClick={() => setTrainingFeedPage(p => (p * ITEMS_PER_PAGE < unifiedTrainingFeed.length ? p + 1 : p))}
                            disabled={trainingFeedPage * ITEMS_PER_PAGE >= unifiedTrainingFeed.length}
                            className={`px-3 py-1.5 rounded-lg font-bold border transition-all ${
                              trainingFeedPage * ITEMS_PER_PAGE >= unifiedTrainingFeed.length ? 'bg-slate-950 text-slate-600 border-slate-800 cursor-not-allowed' : 'bg-slate-950 text-slate-200 border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            Next →
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <DrillsChecklist
                drills={playerDrills.weekly}
                drillChecks={userProfile?.drillChecks}
                weekStart={drillWeekStart}
                onToggle={handleToggleDrill}
                onManageMine={() => setActiveTab('my-drills')}
              />

            </div>
          </div>
        )}

        {/* TAB 3: SQUAD HEALTH MATRIX */}
        {!isPersonalWorkspace && can('view_squad_health_matrix') && activeTab === 'matrix' && (
          <div className="space-y-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex justify-between items-center">
              <div>
                <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                  <IconShieldAlert /> Squad Medical & Workload Matrix
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">Real-time ACWR fatigue monitoring across {currentClub.name}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {memberships.filter(m => m.clubId === activeClubId).map(m => {
                const acwr = computeUserACWR(m.userId);
                const fullName = resolveMemberFullName(m.userId);
                return (
                  <div key={m.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-sm text-white">{fullName}</span>
                      <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold border ${acwr.color} ${acwr.bg} ${acwr.border}`}>
                        {acwr.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between bg-slate-950 p-3 rounded-xl text-xs">
                      <span className="text-slate-400">Predicted ACWR Ratio:</span>
                      <span className="font-extrabold text-white text-sm">{acwr.ratio}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 4: CLUB TRAINING PLANNER */}
        {!isPersonalWorkspace && PLANNER_CAPS.some(can) && activeTab === 'allocator' && (
          <div className="space-y-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                  <IconGrid /> Club Training Planner & Net Allocations
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">Design multi-zone training sessions, net lanes, and live attendance tracking for {currentClub.name}.</p>
              </div>
              {can('create_zone_plans') && (
                <button
                  onClick={() => handleOpenCreateZonePlanModal()}
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs px-4 py-2.5 rounded-xl transition-all shadow flex items-center gap-1.5"
                >
                  <IconPlus /> Create Club Training Plan
                </button>
              )}
            </div>

            {can('mark_attendance') && (
              <AttendanceSummary
                clubMemberships={memberships.filter(m => m.clubId === activeClubId)}
                records={attendanceRecords.filter(r => r.clubId === activeClubId)}
                pollResponses={pollResponses.filter(pr => pr.clubId === activeClubId)}
                squads={currentClub.squads || []}
                seasons={clubSeasons}
                planDates={planDates}
                today={todayFormatted}
              />
            )}

            {clubSeasons.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <label className="flex items-center gap-2">
                  Season:
                  <select
                    aria-label="Planner season"
                    value={effectivePlannerSeason}
                    onChange={(e) => { setPlannerSeason(e.target.value); setClubPlansPage(1); }}
                    className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                  >
                    {clubSeasons.map(s => <option key={s.id} value={`season:${s.id}`}>{s.name}</option>)}
                    <option value="ALL">All sessions</option>
                    <option value="NONE">Not in any season</option>
                  </select>
                </label>
                <span data-testid="planner-season-count">
                  {clubWorkspacePlans.length} of {allClubPlans.length} session{allClubPlans.length === 1 ? '' : 's'}
                </span>
              </div>
            )}

            <div className="space-y-4">
              {clubWorkspacePlans.length === 0 ? (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-400">
                  {allClubPlans.length === 0
                    ? `No club training plans published yet for ${currentClub.name}. Click the button above to create your first session!`
                    : 'No sessions in this season. Choose another season above, or "All sessions".'}
                </div>
              ) : (
                <div className="space-y-4">
                  {paginatedClubWorkspacePlans.map(plan => {
                    const isPastPlan = plan.date < todayFormatted;
                    const slot = plan.timeSlots?.[0];
                    const availableSquads = currentClub.squads || [];
                    const customZonesList = slot?.customZones || [
                      { id: 'zone-2', title: 'Zone 2: Center Wicket Scenario', activityText: slot?.centerWicket?.title || 'Match Scenario', squadIds: [] },
                      { id: 'zone-3', title: 'Zone 3: Fielding & Boundary Relay', activityText: slot?.fieldingStation?.title || 'Fielding Drills', squadIds: [] }
                    ];

                    const sessionPollResponses = pollResponses.filter(pr => pr.planId === plan.id);
                    const attendingList = sessionPollResponses.filter(pr => pr.status === 'ATTENDING');
                    const declinedList = sessionPollResponses.filter(pr => pr.status === 'DECLINED');
                    const maybeList = sessionPollResponses.filter(pr => pr.status === 'MAYBE');

                    const isVisibleToPlayers = plan.visibleToPlayers !== false;
                    const isExpanded = !!expandedClubPlanIds[plan.id];

                    return (
                      <div key={plan.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                        
                        <div 
                          onClick={() => setExpandedClubPlanIds(prev => ({ ...prev, [plan.id]: !prev[plan.id] }))}
                          className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 cursor-pointer select-none"
                        >
                          <div>
                            <h3 className="font-black text-base text-white tracking-tight">
                              📅 {plan.date}
                            </h3>
                            <h4 className="font-semibold text-xs text-slate-200 mt-0.5">
                              {plan.title} — <span className="text-slate-400">⏰ {slot?.time || '6:00 PM - 7:30 PM'}</span>
                            </h4>
                          </div>

                          <div className="flex items-center gap-3 ml-auto sm:ml-0">
                            <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold border ${isVisibleToPlayers ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-slate-800 text-slate-400 border-slate-700'}`}>
                              {isVisibleToPlayers ? '👁️ Visible to Players' : '🔒 Hidden from Players'}
                            </span>
                            <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-950 text-slate-300 border border-slate-800">
                              {isExpanded ? '▲ Collapse' : '▼ Expand'}
                            </span>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="space-y-4 pt-4 mt-3 border-t border-slate-800 animate-fadeIn">
                            <div className="flex flex-wrap items-center gap-2 justify-end">
                              {can('edit_zone_plans') && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (isPastPlan) return;
                                    handleOpenCreateZonePlanModal(plan);
                                  }}
                                  disabled={isPastPlan}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                                    isPastPlan ? 'bg-slate-950 text-slate-600 border border-slate-800 cursor-not-allowed' : 'bg-slate-950 hover:bg-slate-800 text-emerald-400 border border-slate-800'
                                  }`}
                                >
                                  ✏️ Edit
                                </button>
                              )}

                              {can('create_zone_plans') && (
                                <button
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    try {
                                      const duplicatedZonePlan = {
                                        clubId: plan.clubId || activeClubId,
                                        title: plan.title + ' (Copy)',
                                        date: getNextWeekFormatted(),
                                        pollEnabled: plan.pollEnabled !== false,
                                        visibleToPlayers: true,
                                        timeSlots: plan.timeSlots || [],
                                        createdAt: new Date().toISOString()
                                      };
                                      await addDoc(collection(db, 'zone_plans'), duplicatedZonePlan);
                                      triggerNotify('Training night plan duplicated for next week! ✓', 'success');
                                    } catch (err) {
                                      console.error("Error duplicating zone plan:", err);
                                    }
                                  }}
                                  className="bg-slate-950 hover:bg-slate-800 text-indigo-400 border border-slate-800 px-3 py-1.5 rounded-xl text-xs font-bold transition-all"
                                >
                                  📋 Duplicate
                                </button>
                              )}

                              {can('edit_zone_plans') && (
                                <button
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    if (isPastPlan) return;
                                    const planRef = doc(db, 'zone_plans', plan.id);
                                    await deleteDoc(planRef);
                                    triggerNotify('Training plan deleted from Firestore.', 'info');
                                  }}
                                  disabled={isPastPlan}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                                    isPastPlan ? 'bg-slate-950 text-slate-600 border border-slate-800 cursor-not-allowed' : 'bg-slate-950 hover:bg-rose-950/40 text-rose-400 border border-slate-800'
                                  }`}
                                >
                                  Delete Plan
                                </button>
                              )}
                            </div>

                            {can('mark_attendance') && (
                              <AttendanceRegister
                                plan={plan}
                                clubMemberships={memberships.filter(m => m.clubId === plan.clubId)}
                                pollResponses={sessionPollResponses}
                                records={attendanceRecords.filter(r => r.planId === plan.id)}
                                isOpen={plan.date <= todayFormatted}
                                onMark={(userId, status) => markAttendance(plan, userId, status)}
                                onFill={(entries) => fillAttendanceFromPoll(plan, entries)}
                              />
                            )}

                            {plan.pollEnabled !== false && can('view_poll_results') && (
                              <div className="bg-slate-950 p-4 rounded-xl border border-emerald-500/30 space-y-3">
                                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-800 pb-2">
                                  <span className="font-extrabold text-xs text-emerald-400">📊 Live Attendance Poll Results</span>
                                  <div className="flex items-center gap-2 text-xs">
                                    <span className="bg-emerald-500/20 text-emerald-300 px-2.5 py-0.5 rounded font-bold">✓ Attending: {attendingList.length}</span>
                                    <span className="bg-rose-500/20 text-rose-300 px-2.5 py-0.5 rounded font-bold">✕ Declined: {declinedList.length}</span>
                                    <span className="bg-amber-500/20 text-amber-300 px-2.5 py-0.5 rounded font-bold">? Maybe: {maybeList.length}</span>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                                  <div className="bg-emerald-500/5 p-3 rounded-xl border border-emerald-500/20 space-y-1">
                                    <span className="font-bold text-emerald-400 block">Attending ({attendingList.length})</span>
                                    <div className="text-slate-300 text-[11px]">
                                      {attendingList.length > 0 ? attendingList.map(a => a.userName).join(', ') : <span className="text-slate-500 italic">No responses yet</span>}
                                    </div>
                                  </div>

                                  <div className="bg-rose-500/5 p-3 rounded-xl border border-rose-500/20 space-y-1">
                                    <span className="font-bold text-rose-400 block">Declined ({declinedList.length})</span>
                                    <div className="text-slate-300 text-[11px]">
                                      {declinedList.length > 0 ? declinedList.map(a => a.userName).join(', ') : <span className="text-slate-500 italic">None</span>}
                                    </div>
                                  </div>

                                  <div className="bg-amber-500/5 p-3 rounded-xl border border-amber-500/20 space-y-1">
                                    <span className="font-bold text-amber-400 block">Maybe ({maybeList.length})</span>
                                    <div className="text-slate-300 text-[11px]">
                                      {maybeList.length > 0 ? maybeList.map(a => a.userName).join(', ') : <span className="text-slate-500 italic">None</span>}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
                              <div className="bg-slate-950 p-3.5 rounded-xl border border-emerald-500/30 space-y-2">
                                <span className="font-extrabold text-xs text-emerald-400 block border-b border-slate-800 pb-1">
                                  🏏 Zone 1: Net Lanes & Allocation
                                </span>
                                {slot?.netLanes && slot.netLanes.length > 0 ? (
                                  <div className="space-y-2">
                                    {slot.netLanes.map((lane, idx) => (
                                      <div key={lane.id || idx} className="bg-slate-900 p-2 rounded border border-slate-800 text-[11px] space-y-1">
                                        <span className="font-bold text-slate-200 block text-emerald-300">{lane.name}</span>
                                        <div className="text-slate-400">
                                          <span>Batters: <strong className="text-slate-200">{typeof lane.batters === 'string' ? lane.batters : (Array.isArray(lane.batters) ? lane.batters.join(', ') : 'Unassigned')}</strong></span>
                                        </div>
                                        <div className="text-slate-400">
                                          <span>Bowlers: <strong className="text-emerald-400">{typeof lane.bowlersText === 'string' ? lane.bowlersText : 'Unassigned'}</strong></span>
                                        </div>
                                        {Array.isArray(lane.squadIds) && lane.squadIds.length > 0 && (
                                          <div className="text-slate-400">
                                            <span>Squads: <strong className="text-indigo-300">{lane.squadIds.map(id => availableSquads.find(sq => sq.id === id)?.name).filter(Boolean).join(', ') || 'Unknown squad'}</strong></span>
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-[11px] text-slate-500 italic block">No net lanes configured</span>
                                )}
                              </div>

                              {customZonesList.map((zone, zIdx) => {
                                const assignedSquadNames = (zone.squadIds || []).map(sqId => {
                                  const foundSq = availableSquads.find(s => s.id === sqId);
                                  return foundSq ? foundSq.name : null;
                                }).filter(Boolean);

                                return (
                                  <div key={zone.id || zIdx} className="bg-slate-950 p-3.5 rounded-xl border border-indigo-500/30 space-y-2">
                                    <span className="font-extrabold text-xs text-indigo-400 block border-b border-slate-800 pb-1">
                                      🏟️ {zone.title || `Zone ${zIdx + 2}`}
                                    </span>
                                    <div className="bg-slate-900 p-2 rounded border border-slate-800 text-[11px] space-y-1">
                                      <span className="text-slate-200 font-semibold block">
                                        {zone.activityText || 'No activity specified'}
                                      </span>
                                      <div className="text-slate-400 pt-1 border-t border-slate-800">
                                        <span>Squads: <strong className="text-emerald-400">{assignedSquadNames.length > 0 ? assignedSquadNames.join(', ') : 'None Assigned'}</strong></span>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                      </div>
                    );
                  })}

                  {clubWorkspacePlans.length > ITEMS_PER_PAGE && (
                    <div className="flex justify-between items-center bg-slate-900 border border-slate-800 p-3 rounded-xl text-xs">
                      <span className="text-slate-400 font-semibold">
                        Showing page {clubPlansPage} of {Math.ceil(clubWorkspacePlans.length / ITEMS_PER_PAGE)}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setClubPlansPage(p => Math.max(1, p - 1))}
                          disabled={clubPlansPage === 1}
                          className={`px-3 py-1.5 rounded-lg font-bold border transition-all ${
                            clubPlansPage === 1 ? 'bg-slate-950 text-slate-600 border-slate-800 cursor-not-allowed' : 'bg-slate-950 text-slate-200 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          ← Previous
                        </button>
                        <button
                          onClick={() => setClubPlansPage(p => (p * ITEMS_PER_PAGE < clubWorkspacePlans.length ? p + 1 : p))}
                          disabled={clubPlansPage * ITEMS_PER_PAGE >= clubWorkspacePlans.length}
                          className={`px-3 py-1.5 rounded-lg font-bold border transition-all ${
                            clubPlansPage * ITEMS_PER_PAGE >= clubWorkspacePlans.length ? 'bg-slate-950 text-slate-600 border-slate-800 cursor-not-allowed' : 'bg-slate-950 text-slate-200 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          Next →
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        
        {/* TAB 5: ANNOUNCEMENTS & NOTICES */}
        {activeTab === 'announcements' && (
          <div className="space-y-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                  <IconMegaphone /> Club & Squad Announcements Board
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isPersonalWorkspace 
                    ? "Important notices and broadcasts across all your clubs." 
                    : `Important notices, weather updates, and broadcasts for ${currentClub.name}.`}
                </p>
              </div>

              {can('broadcast_announcements') && (
                <button
                  onClick={() => setShowAnnouncementModal(true)}
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs px-4 py-2.5 rounded-xl transition-all shadow flex items-center gap-1.5"
                >
                  <IconPlus /> Post Broadcast Notice
                </button>
              )}
            </div>

            <div className="space-y-4">
              {(() => {
                const filteredAnnouncements = unifiedAnnouncements.filter(ann => {
				  const target = ann.targetSquadId || ann.squadId;
				  
				  if (!target || target.toUpperCase() === 'ALL' || target === '') {
					return true;
				  }
				  
				  if (!isPersonalWorkspace && can('broadcast_announcements')) {
					return true;
				  }
				  
				  return typeof currentUserAssignedSquadIds !== 'undefined' && currentUserAssignedSquadIds.includes(target);
				});

                return filteredAnnouncements.length === 0 ? (
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-400">
                    No announcements found.
                  </div>
                ) : (
                  filteredAnnouncements.map(ann => {
                    const parentClub = clubs.find(c => c.id === ann.clubId);
                    const clubAbbr = parentClub ? (parentClub.abbreviation || parentClub.code) : '';
                    const targetSquadName = ann.targetSquadId === 'ALL' ? 'Entire Club' : (parentClub?.squads?.find(s => s.id === ann.targetSquadId)?.name || 'Targeted Squad');
                    
                    return (
                      <div key={ann.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-800 pb-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-extrabold text-indigo-400 bg-indigo-500/10 px-2.5 py-0.5 rounded border border-indigo-500/20">
                                {isPersonalWorkspace && clubAbbr ? `🏏 ${clubAbbr} — ` : ''}📢 {targetSquadName}
                              </span>
                              <h3 className="font-bold text-base text-white">{ann.title}</h3>
                            </div>
                            <span className="text-xs text-slate-400 mt-1 block">Posted by <strong className="text-slate-200">{ann.authorName}</strong> | 📅 {ann.createdAt?.split('T')[0]}</span>
                          </div>

                          {can('broadcast_announcements') && (
                            <button
                              onClick={async () => {
                                await deleteDoc(doc(db, 'announcements', ann.id));
                                triggerNotify('Announcement deleted.', 'info');
                              }}
                              className="bg-slate-950 hover:bg-rose-950/40 text-rose-400 border border-slate-800 px-3 py-1.5 rounded-xl text-xs font-bold transition-all"
                            >
                              Delete Notice
                            </button>
                          )}
                        </div>

                        <p className="text-xs text-slate-200 leading-relaxed bg-slate-950 p-4 rounded-xl border border-slate-800">
                          {ann.message}
                        </p>
                      </div>
                    );
                  })
                );
              })()}
            </div>
          </div>
        )}

        {/* TAB 6: CLUB ROSTER & CAPABILITY MATRIX */}
        {!isPersonalWorkspace && can('manage_drills') && activeTab === 'drills' && (
          <ClubDrillsLibrary
            club={currentClub}
            drills={currentClubDrills}
            onCreate={createClubDrill}
            onUpdate={updateClubDrill}
            onDelete={deleteClubDrill}
            onSaveAssignments={saveDrillAssignments}
          />
        )}

        {!isPersonalWorkspace && ROSTER_TAB_CAPS.some(can) && activeTab === 'roster' && (
          <div className="space-y-6">
            {can('manage_roster') && (
              <div className="bg-gradient-to-r from-emerald-950/60 via-slate-900 to-slate-900 border border-emerald-500/30 rounded-2xl p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded border border-emerald-500/20">
                      CLUB INVITE CODE: <strong className="text-white tracking-widest">{currentClub.code || 'CC2026'}</strong>
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-white mt-1.5">{currentClub.name} - Member Roster & Dynamic Capability Matrix</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Create custom roles and toggle capabilities to tailor what each role can do.</p>
                </div>
  
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(currentClub.code || 'CC2026');
                      triggerNotify('Copied Club Code "' + (currentClub.code || 'CC2026') + '" to clipboard!', 'success');
                    }}
                    className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs px-4 py-2.5 rounded-xl transition-all shadow flex items-center gap-2 whitespace-nowrap"
                  >
                    📋 Copy Invite Code
                  </button>
                </div>
              </div>
            )}

            {/* DYNAMIC CAPABILITY MATRIX ROLE BUILDER (ALPHABETICAL STACKED CARDS) */}
            {can('configure_roles') && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
                
                <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-slate-800 pb-5">
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-100 flex items-center gap-2">
                      🛠️ Dynamic Role Builder & Capability Matrix
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Create custom roles and toggle capabilities directly on each role card below.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 w-full lg:w-auto">
                    <input
                      type="text"
                      value={newRoleName}
                      onChange={(e) => setNewRoleName(e.target.value)}
                      placeholder="New Role Name (e.g. S&C Coach)"
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500 w-full sm:w-60"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!newRoleName.trim()) return;
                        const roleObj = { name: newRoleName.trim(), capabilities: [] };
                        const clubRef = doc(db, 'clubs', activeClubId);
                        const existingRoles = Array.isArray(currentClub.customRoles) ? currentClub.customRoles : [];
                        await updateDoc(clubRef, {
                          customRoles: [...existingRoles, roleObj]
                        });
                        setNewRoleName('');
                        triggerNotify(`Created custom role "${roleObj.name}"! Now assign capabilities below.`, 'success');
                      }}
                      className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs px-4 py-2 rounded-xl transition-all shadow whitespace-nowrap"
                    >
                      + Create Role
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                    Active Club Roles & Full Capability Audit Matrix (Alphabetical Order)
                  </span>

                  <div className="space-y-3">
                    {(Array.isArray(currentClub.customRoles) ? currentClub.customRoles : [])
                      .slice()
                      .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
                      .map((rDef, index) => {
                        // Full access comes from holding '*', not from the name.
                        // 'Player' is protected because invite-code joins use it.
                        const isAdminRole = Array.isArray(rDef.capabilities) && rDef.capabilities.includes('*');
                        const isProtectedRole = isAdminRole || rDef.name === 'Player';
                        const isRoleExpanded = expandedRoles[rDef.name] ?? false;

                        return (
                          <div key={index} className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-lg transition-all">
                            
                            {/* Role Header (Click to Toggle Collapse) */}
                            <div 
                              className="flex justify-between items-center cursor-pointer select-none"
                              onClick={() => {
                                setExpandedRoles(prev => ({ ...prev, [rDef.name]: !isRoleExpanded }));
                              }}
                            >
                              <div>
                                <div className="flex items-center gap-2">
                                  <h4 className="font-extrabold text-sm text-white">🏷️ {rDef.name}</h4>
                                  {isProtectedRole && (
                                    <span className="text-[9px] bg-indigo-500/10 text-indigo-400 px-2 py-0.5 rounded border border-indigo-500/20 font-bold">
                                      System Role
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                  {isAdminRole ? 'Full system administrator access (*)' : `${Array.isArray(rDef.capabilities) ? rDef.capabilities.length : 0} of ${MASTER_CAPABILITIES_CATALOGUE.length} capabilities assigned`}
                                </p>
                              </div>

                              <div className="flex items-center gap-3">
                                <span className="text-xs text-indigo-400 bg-indigo-500/10 px-3 py-1.5 rounded-xl border border-indigo-500/20 font-bold transition-all hover:bg-indigo-500/20">
                                  {isRoleExpanded ? '▲ Collapse Matrix' : '▼ Expand Matrix'}
                                </span>

                                {!isProtectedRole && (
                                  <button
                                    onClick={async (e) => {
                                      e.stopPropagation();
                                      const clubRef = doc(db, 'clubs', activeClubId);
                                      const updated = currentClub.customRoles.filter(r => r.name !== rDef.name);
                                      await updateDoc(clubRef, { customRoles: updated });
                                      triggerNotify(`Removed role "${rDef.name}"`, 'info');
                                    }}
                                    className="text-slate-500 hover:text-rose-400 font-bold text-xs bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-800 transition-all"
                                  >
                                    🗑️ Delete
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Collapsible Capability Grid */}
                            {isRoleExpanded && (
                              <div className="border-t border-slate-800/80 pt-4 space-y-3 animate-fadeIn">
                                <span className="text-[10px] text-slate-400 uppercase font-bold block">
                                  {isAdminRole ? 'All Permissions Enabled' : 'Click capability chips to toggle permissions:'}
                                </span>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                                  {MASTER_CAPABILITIES_CATALOGUE.map(cap => {
                                    const hasCap = isAdminRole || (Array.isArray(rDef.capabilities) && rDef.capabilities.includes(cap.key));

                                    return (
                                      <button
                                        key={cap.key}
                                        type="button"
                                        disabled={isAdminRole}
                                        onClick={async () => {
                                          if (isAdminRole) return;
                                          if (!hasCap && !can(cap.key)) {
                                            triggerNotify(`You can't add "${cap.label}": you don't have that permission yourself.`, 'info');
                                            return;
                                          }

                                          const currentCaps = Array.isArray(rDef.capabilities) ? rDef.capabilities : [];
                                          let newCaps;
                                          if (hasCap) {
                                            newCaps = currentCaps.filter(c => c !== cap.key);
                                          } else {
                                            newCaps = [...currentCaps, cap.key];
                                          }

                                          const updatedRoles = currentClub.customRoles.map(r => r.name === rDef.name ? { ...r, capabilities: newCaps } : r);
                                          const clubRef = doc(db, 'clubs', activeClubId);
                                          await updateDoc(clubRef, { customRoles: updatedRoles });
                                          triggerNotify(`Updated capabilities for "${rDef.name}" ✓`, 'success');
                                        }}
                                        className={`p-2.5 rounded-xl border text-left flex items-center justify-between transition-all ${
                                          isAdminRole 
                                            ? 'bg-emerald-500/10 text-emerald-300/80 border-emerald-500/30 cursor-default' 
                                            : hasCap 
                                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 font-bold shadow' 
                                              : 'bg-slate-900 text-slate-500 border-slate-800 hover:border-slate-700'
                                        }`}
                                      >
                                        <span className="truncate pr-2">{cap.label}</span>
                                        <span className="text-xs font-mono font-bold">{hasCap ? '✓' : '+'}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                          </div>
                        );
                      })}
                  </div>
                </div>

              </div>
            )}

            {can('manage_club_settings') && (
              <ClubSeasons
                seasons={clubSeasons}
                plans={allClubPlans}
                today={todayFormatted}
                onSave={async (next) => {
                  try {
                    await updateDoc(doc(db, 'clubs', activeClubId), { seasons: next });
                    triggerNotify('Club seasons saved ✓', 'success');
                  } catch (err) {
                    console.error('Error saving seasons:', err);
                    triggerNotify("Couldn't save seasons. Please try again.", 'info');
                    throw err;
                  }
                }}
              />
            )}

            {/* SQUAD & ROSTER MANAGEMENT */}
            <div className="space-y-6">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <h3 className="font-bold text-sm text-slate-100 flex items-center gap-2">
                      🏟️ Club Squad & Age Group Management
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">Create and manage sub-teams (e.g. 1st XI Senior, Under-19 Academy) for {currentClub.name}.</p>
                  </div>
                </div>

                {can('manage_squads') && (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      id="custom-squad-input"
                      placeholder="e.g. 3rd XI League, Under-15 Academy"
                      className="flex-grow bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      onClick={async () => {
                        const input = document.getElementById('custom-squad-input');
                        if (!input || !input.value.trim()) return;
                        const squadName = input.value.trim();
                        const newSquadObj = {
                          id: 'squad-' + Date.now(),
                          name: squadName
                        };
                        const clubRef = doc(db, 'clubs', activeClubId);
                        await updateDoc(clubRef, {
                          squads: [...(currentClub.squads || []), newSquadObj]
                        });
                        input.value = '';
                        triggerNotify('Created squad "' + squadName + '" in Firestore!', 'success');
                      }}
                      className="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 font-bold border border-emerald-500/40 text-xs px-4 py-2.5 rounded-xl transition-all whitespace-nowrap"
                    >
                      + Create Squad
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  {(currentClub.squads || []).map((sq) => (
                    <span key={sq.id} className="bg-slate-950 text-slate-300 border border-slate-800 text-xs px-3 py-1 rounded-xl flex items-center gap-2 font-semibold">
                      <span className="text-emerald-400">🏏</span> {sq.name}
                      {can('manage_squads') && (currentClub.squads || []).length > 1 && (
                        <button
                          onClick={async () => {
                            const clubRef = doc(db, 'clubs', activeClubId);
                            const updatedSquads = (currentClub.squads || []).filter(s => s.id !== sq.id);
                            await updateDoc(clubRef, { squads: updatedSquads });
                            triggerNotify('Removed squad "' + sq.name + '".', 'info');
                          }}
                          className="text-slate-500 hover:text-rose-400 text-xs font-bold"
                        >
                          ✕
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              {can('manage_roster') && (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                  <div className="border-b border-slate-800 pb-3 flex justify-between items-center">
                    <div>
                      <h3 className="font-bold text-sm text-slate-100 flex items-center gap-2">
                        👥 Active Club Roster ({memberships.filter(m => m.clubId === activeClubId).length} Members)
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">Sorted alphabetically. Click to expand controls for roles and squads.</p>
                    </div>
                  </div>
  
                  <div className="space-y-3">
                    {memberships
                      .filter(m => m.clubId === activeClubId)
                      .slice()
                      .sort((a, b) => {
                        const nameA = resolveMemberFullName(a.userId) || '';
                        const nameB = resolveMemberFullName(b.userId) || '';
                        return nameA.localeCompare(nameB);
                      })
                      .map(m => {
                        const displayName = resolveMemberFullName(m.userId);
                        const isExpanded = expandedMembers[m.id] ?? false;
                        
                        const currentRoles = Array.isArray(m.roles) ? m.roles : [m.roles || 'Player'];
                        const currentSquadIds = Array.isArray(m.squadIds) ? m.squadIds : [m.squadIds || ''];
  
                        const availableRoleNames = (Array.isArray(currentClub.customRoles) ? currentClub.customRoles : [
                          { name: 'Admin' },
                          { name: 'Player' },
                          { name: 'Head Coach' }
                        ]).map(r => r.name);
  
                        const availableSquads = currentClub.squads || [];
  
                        return (
                          <div key={m.id} className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-4 transition-all">
                            
                            <div 
                              className="flex justify-between items-center cursor-pointer select-none"
                              onClick={() => {
                                setExpandedMembers(prev => ({ ...prev, [m.id]: !isExpanded }));
                              }}
                            >
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-extrabold text-sm text-white">{displayName}</span>
                                  {currentRoles.map((r, i) => (
                                    <span key={i} className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] px-2 py-0.5 rounded font-bold">
                                      {r}
                                    </span>
                                  ))}
                                </div>
                                <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
                                  {m.email || 'Email: N/A'}
                                </p>
                              </div>
  
                              <div className="flex items-center gap-3">
                                <span className="text-xs text-indigo-400 bg-indigo-500/10 px-3 py-1.5 rounded-xl border border-indigo-500/20 font-bold transition-all hover:bg-indigo-500/20">
                                  {isExpanded ? '▲ Collapse' : '▼ Expand Controls'}
                                </span>
                              </div>
                            </div>
  
                            {isExpanded && (
                              <div className="border-t border-slate-800/80 pt-4 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 text-xs">
                                
                                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 w-full lg:w-auto">
                                  
                                  <div className="flex flex-col space-y-1 w-full sm:w-auto">
                                    <span className="text-[9px] text-slate-400 uppercase font-bold">Assigned Roles (Multi-select)</span>
                                    <div className="flex flex-wrap gap-1.5 max-w-xs">
                                      {availableRoleNames.map((roleName, rIdx) => {
                                        const isChecked = currentRoles.includes(roleName);
                                        return (
                                          <button
                                            key={rIdx}
                                            type="button"
                                            onClick={async () => {
                                              let updatedRoles;
                                              if (isChecked) {
                                                if (currentRoles.length === 1) {
                                                  triggerNotify(`${displayName} needs at least one role. Add the new role first, then remove this one.`, 'info');
                                                  return;
                                                }
                                                updatedRoles = currentRoles.filter(r => r !== roleName);
                                              } else {
                                                // No escalation: you can only grant a role whose
                                                // permissions you already hold yourself.
                                                const grantCaps = computeCapabilities([roleName], currentClub.customRoles);
                                                if (!grantCaps.every(cap => can(cap))) {
                                                  triggerNotify(`You can't assign "${roleName}": it includes permissions you don't have.`, 'info');
                                                  return;
                                                }
                                                updatedRoles = [...currentRoles, roleName];
                                              }
                                              if (wouldLeaveClubWithoutFullAccess(m.id, updatedRoles)) {
                                                triggerNotify('At least one member must keep a role with all permissions.', 'info');
                                                return;
                                              }
                                              const memRef = doc(db, 'memberships', m.id);
                                              await updateDoc(memRef, { roles: updatedRoles });
                                              triggerNotify(`Updated roles for ${displayName}`, 'success');
                                            }}
                                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all ${
                                              isChecked 
                                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50' 
                                                : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-700'
                                            }`}
                                          >
                                            {isChecked ? '✓ ' : '+ '}{roleName}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
  
                                  <div className="flex flex-col space-y-1 w-full sm:w-auto">
                                    <span className="text-[9px] text-slate-400 uppercase font-bold">Assigned Squads (Multi-select)</span>
                                    <div className="flex flex-wrap gap-1.5 max-w-xs">
                                      {availableSquads.map((squad) => {
                                        const isAssigned = currentSquadIds.includes(squad.id);
                                        return (
                                          <button
                                            key={squad.id}
                                            type="button"
                                            onClick={async () => {
                                              let updatedSquads;
                                              if (isAssigned) {
                                                updatedSquads = currentSquadIds.filter(id => id !== squad.id);
                                              } else {
                                                updatedSquads = [...currentSquadIds, squad.id];
                                              }
                                              const memRef = doc(db, 'memberships', m.id);
                                              await updateDoc(memRef, { squadIds: updatedSquads });
                                              triggerNotify(`Assigned ${displayName} to squad ${squad.name}`, 'success');
                                            }}
                                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all ${
                                              isAssigned 
                                                ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/50' 
                                                : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-700'
                                            }`}
                                          >
                                            {isAssigned ? '✓ ' : '+ '}{squad.name}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
  
                                </div>
  
                                <button
                                  onClick={async () => {
                                    if (wouldLeaveClubWithoutFullAccess(m.id, null)) {
                                      triggerNotify('At least one member must keep a role with all permissions.', 'info');
                                      return;
                                    }
                                    const memRef = doc(db, 'memberships', m.id);
                                    await deleteDoc(memRef);
                                    triggerNotify('Removed member from club roster.', 'info');
                                  }}
                                  className="bg-slate-900 hover:bg-rose-950/40 text-rose-400 border border-slate-800 px-3 py-1.5 rounded-xl font-bold transition-all text-xs whitespace-nowrap self-end lg:self-center"
                                >
                                  Remove Member
                                </button>
  
                              </div>
                            )}
  
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>

          </div>
        )}
          
      </main>

      {/* MODAL: CREATE PLAN */}
      {showCreatePlanModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-start justify-center p-4 overflow-y-auto py-10">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl p-6 shadow-2xl space-y-4 my-auto">
            
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="font-extrabold text-base text-white flex items-center gap-2">
                🏏 Create / Edit Club Training Plan
              </h3>
              <button onClick={() => setShowCreatePlanModal(false)} className="text-slate-400 hover:text-white font-bold text-xs">
                ✕ Close
              </button>
            </div>

            <form onSubmit={handleSaveZonePlan} className="space-y-4">
              <div>
                <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Session Title</label>
                <input
                  type="text"
                  value={newPlanTitle}
                  onChange={(e) => setNewPlanTitle(e.target.value)}
                  placeholder="e.g. Tuesday Night Main Squad Microcycle"
                  required
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-emerald-500 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Session Date</label>
                  <input
                    type="date"
                    value={newPlanDate}
                    onChange={(e) => setNewPlanDate(e.target.value)}
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Time Slot</label>
                  <input
                    type="text"
                    value={newPlanTime}
                    onChange={(e) => setNewPlanTime(e.target.value)}
                    placeholder="e.g. 6:00 PM - 7:30 PM"
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

                <div className="space-y-4 pt-2">
                  <div className="bg-slate-950 p-4 rounded-xl border border-emerald-500/30 space-y-3">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-800 pb-3">
                      <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-200 font-bold">
                        <input
                          type="checkbox"
                          checked={newPollEnabled}
                          onChange={(e) => setNewPollEnabled(e.target.checked)}
                          className="accent-emerald-500 rounded h-4 w-4"
                        />
                        Enable Attendance Poll for this Session
                      </label>

                      <label className={`flex items-center gap-2 cursor-pointer text-xs font-bold ${newPlanDate < todayFormatted ? 'opacity-50 cursor-not-allowed' : 'text-emerald-400'}`}>
                        <input
                          type="checkbox"
                          disabled={newPlanDate < todayFormatted}
                          checked={newVisibleToPlayers}
                          onChange={(e) => setNewVisibleToPlayers(e.target.checked)}
                          className="accent-emerald-500 rounded h-4 w-4"
                        />
                        👁️ Visible to Players
                      </label>
                    </div>
                  </div>

                  <div className="bg-slate-950 p-4 rounded-xl border border-emerald-500/30 space-y-3">
                    <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                      <h4 className="font-extrabold text-xs text-emerald-400">🏏 Zone 1: Net Lanes & Allocation</h4>
                      <button
                        type="button"
                        onClick={() => setNewNetLanes(prev => [...prev, { id: 'lane-' + Date.now(), name: 'Lane ' + (prev.length + 1) + ': Custom', batters: '', bowlersText: '', squadIds: [] }])}
                        className="bg-emerald-500/20 text-emerald-400 font-bold text-[10px] px-2.5 py-1 rounded-lg border border-emerald-500/40"
                      >
                        + Add Net Lane
                      </button>
                    </div>

                    {newNetLanes.length === 0 && (
                      <p className="text-[11px] text-slate-500 italic">No net lanes in this session. Use "+ Add Net Lane" to add one.</p>
                    )}

                    {newNetLanes.map((lane, index) => (
                      <div key={lane.id || index} className="bg-slate-900 p-3 rounded-xl border border-slate-800 space-y-2.5">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={lane.name}
                            onChange={(e) => {
                              const val = e.target.value;
                              setNewNetLanes(prev => prev.map((l, idx) => idx === index ? { ...l, name: val } : l));
                            }}
                            className="bg-slate-950 border border-slate-800 text-emerald-300 font-bold text-xs p-2 rounded-lg flex-grow min-w-0"
                          />
                          <button
                            type="button"
                            onClick={() => setNewNetLanes(prev => prev.filter((_, idx) => idx !== index))}
                            className="text-slate-500 hover:text-rose-400 text-xs font-bold px-2 py-1 whitespace-nowrap"
                          >
                            ✕ Delete Lane
                          </button>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[9px] text-slate-400 uppercase font-bold block">Assigned Batters (Select from Club Roster)</label>
                          <div className="flex gap-2">
                            <select
                              onChange={(e) => {
                                if (!e.target.value) return;
                                const selected = e.target.value;
                                const current = lane.batters ? lane.batters.split(', ').filter(Boolean) : [];
                                if (!current.includes(selected)) {
                                  const updated = [...current, selected].join(', ');
                                  setNewNetLanes(prev => prev.map((l, idx) => idx === index ? { ...l, batters: updated } : l));
                                }
                                e.target.value = '';
                              }}
                              className="bg-slate-950 border border-slate-800 text-slate-200 text-xs p-2 rounded-xl focus:outline-none focus:border-emerald-500 w-1/2"
                            >
                              <option value="">+ Add Batter from Club Roster...</option>
                              {clubRosterList.map(member => (
                                <option key={member.id} value={member.name}>{member.name} ({member.roleString})</option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={lane.batters}
                              onChange={(e) => {
                                const val = e.target.value;
                                setNewNetLanes(prev => prev.map((l, idx) => idx === index ? { ...l, batters: val } : l));
                              }}
                              placeholder="Or type batters manually..."
                              className="bg-slate-950 border border-slate-800 text-slate-200 text-xs p-2 rounded-xl focus:outline-none focus:border-emerald-500 flex-grow"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[9px] text-slate-400 uppercase font-bold block">Assigned Bowlers & Quotas</label>
                          <div className="flex gap-2">
                            <select
                              onChange={(e) => {
                                if (!e.target.value) return;
                                const selected = e.target.value;
                                const current = lane.bowlersText ? lane.bowlersText.split(', ').filter(Boolean) : [];
                                const formatted = `${selected} (36b)`;
                                if (!current.some(b => b.includes(selected))) {
                                  const updated = [...current, formatted].join(', ');
                                  setNewNetLanes(prev => prev.map((l, idx) => idx === index ? { ...l, bowlersText: updated } : l));
                                }
                                e.target.value = '';
                              }}
                              className="bg-slate-950 border border-slate-800 text-slate-200 text-xs p-2 rounded-xl focus:outline-none focus:border-emerald-500 w-1/2"
                            >
                              <option value="">+ Add Bowler from Club Roster...</option>
                              {clubRosterList.map(member => (
                                <option key={member.id} value={member.name}>{member.name} ({member.roleString})</option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={lane.bowlersText}
                              onChange={(e) => {
                                const val = e.target.value;
                                setNewNetLanes(prev => prev.map((l, idx) => idx === index ? { ...l, bowlersText: val } : l));
                              }}
                              placeholder="Or type bowlers & balls (e.g. Pat Cummins (36b))"
                              className="bg-slate-950 border border-slate-800 text-slate-200 text-xs p-2 rounded-xl focus:outline-none focus:border-emerald-500 flex-grow"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[9px] text-slate-400 uppercase font-bold block">Assign Squads to this Net Lane</label>
                          <div className="flex flex-wrap gap-1.5">
                            {(currentClub.squads || []).map(sq => {
                              const isAssigned = (lane.squadIds || []).includes(sq.id);
                              return (
                                <button
                                  key={sq.id}
                                  type="button"
                                  onClick={() => {
                                    const currentSqIds = lane.squadIds || [];
                                    const updatedSqIds = isAssigned
                                      ? currentSqIds.filter(id => id !== sq.id)
                                      : [...currentSqIds, sq.id];
                                    setNewNetLanes(prev => prev.map((l, idx) => idx === index ? { ...l, squadIds: updatedSqIds } : l));
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all ${
                                    isAssigned
                                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                                  }`}
                                >
                                  {isAssigned ? '✓ ' : '+ '}{sq.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="bg-slate-950 p-4 rounded-xl border border-indigo-500/30 space-y-3">
                    <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                      <h4 className="font-extrabold text-xs text-indigo-400">🏟️ Flexible Custom Zones & Activities</h4>
                      <button
                        type="button"
                        onClick={() => {
                          const nextNum = newCustomZones.length + 1;
                          setNewCustomZones(prev => [
                            ...prev, 
                            { id: 'zone-' + Date.now(), title: `Zone ${nextNum}: Custom Activity`, activityText: '', squadIds: [] }
                          ]);
                        }}
                        className="bg-indigo-500/20 text-indigo-300 font-bold text-[10px] px-2.5 py-1 rounded-lg border border-indigo-500/40"
                      >
                        + Add Custom Zone
                      </button>
                    </div>

                    {newCustomZones.map((zone, zIdx) => {
                      const availableSquads = currentClub.squads || [];
                      return (
                        <div key={zone.id || zIdx} className="bg-slate-900 p-3.5 rounded-xl border border-slate-800 space-y-3">
                          <div className="flex justify-between items-center gap-2">
                            <input
                              type="text"
                              value={zone.title}
                              onChange={(e) => {
                                const val = e.target.value;
                                setNewCustomZones(prev => prev.map((z, idx) => idx === zIdx ? { ...z, title: val } : z));
                              }}
                              placeholder="Zone Title (e.g. Zone 2: Center Wicket)"
                              className="bg-slate-950 border border-slate-800 text-indigo-300 font-bold text-xs p-2 rounded-lg flex-grow"
                            />
                            {newCustomZones.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setNewCustomZones(prev => prev.filter((_, idx) => idx !== zIdx))}
                                className="text-slate-500 hover:text-rose-400 text-xs font-bold px-2 py-1"
                              >
                                ✕ Delete Zone
                              </button>
                            )}
                          </div>

                          <div className="space-y-1">
                            <label className="text-[9px] text-slate-400 uppercase font-bold block">Free Text Activity Description</label>
                            <textarea
                              rows="2"
                              value={zone.activityText}
                              onChange={(e) => {
                                const val = e.target.value;
                                setNewCustomZones(prev => prev.map((z, idx) => idx === zIdx ? { ...z, activityText: val } : z));
                              }}
                              placeholder="Describe the activity, scenario, or training focus..."
                              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[9px] text-slate-400 uppercase font-bold block">Assign Multiple Squads to this Activity</label>
                            <div className="flex flex-wrap gap-1.5">
                              {availableSquads.map(sq => {
                                const isAssigned = (zone.squadIds || []).includes(sq.id);
                                return (
                                  <button
                                    key={sq.id}
                                    type="button"
                                    onClick={() => {
                                      const currentSqIds = zone.squadIds || [];
                                      let updatedSqIds;
                                      if (isAssigned) {
                                        updatedSqIds = currentSqIds.filter(id => id !== sq.id);
                                      } else {
                                        updatedSqIds = [...currentSqIds, sq.id];
                                      }
                                      setNewCustomZones(prev => prev.map((z, idx) => idx === zIdx ? { ...z, squadIds: updatedSqIds } : z));
                                    }}
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all ${
                                      isAssigned 
                                        ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/50' 
                                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                                    }`}
                                  >
                                    {isAssigned ? '✓ ' : '+ '}{sq.name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

             {/* Form Action Buttons */}
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreatePlanModal(false)}
                  className="w-1/3 bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 font-bold text-xs py-3 rounded-xl transition-all"
                >
                  Cancel
                </button>
                
                <button
                  type="submit"
                  className="w-2/3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs py-3 rounded-xl transition-all shadow"
                >
                  Save club training plan ✓
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* MODAL: POST ANNOUNCEMENT MODAL */}
      {showAnnouncementModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="font-extrabold text-base text-white flex items-center gap-2">
                📢 Broadcast Notice
              </h3>
              <button onClick={() => setShowAnnouncementModal(false)} className="text-slate-400 hover:text-white font-bold text-xs">
                ✕ Close
              </button>
            </div>

            <form onSubmit={handleSaveAnnouncement} className="space-y-3 pt-1 text-xs">
              <div>
                <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Notice Title</label>
                <input
                  type="text"
                  value={newAnnTitle}
                  onChange={(e) => setNewAnnTitle(e.target.value)}
                  placeholder="e.g. Wet Weather Training Shift"
                  required
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white font-semibold"
                />
              </div>

              <div>
                <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Target Audience</label>
                <select
                  value={newAnnTargetSquadId}
                  onChange={(e) => setNewAnnTargetSquadId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white"
                >
                  <option value="ALL">Entire Club (All Squads)</option>
                  {(currentClub.squads || []).map(sq => (
                    <option key={sq.id} value={sq.id}>{sq.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Message</label>
                <textarea
                  rows="4"
                  value={newAnnMessage}
                  onChange={(e) => setNewAnnMessage(e.target.value)}
                  placeholder="Type your broadcast message here..."
                  required
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white leading-relaxed"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs py-3 rounded-xl transition-all shadow mt-2"
              >
                Broadcast Notice to Club Members ✓
              </button>
            </form>

          </div>
        </div>
      )}

      {/* MODAL: CLUB ONBOARDING MODAL */}
      {showClubOnboardingModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="font-extrabold text-base text-white flex items-center gap-2">
                🏏 Club Onboarding Wizard
              </h3>
              <button onClick={() => setShowClubOnboardingModal(false)} className="text-slate-400 hover:text-white font-bold text-xs">
                ✕ Close
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1.5 rounded-xl border border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => { setOnboardingTab('CREATE'); setOnboardingError(''); }}
                className={`py-2 rounded-lg font-bold transition-all ${
                  onboardingTab === 'CREATE' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                ➕ Create New Club
              </button>
              <button
                type="button"
                onClick={() => { setOnboardingTab('JOIN'); setOnboardingError(''); }}
                className={`py-2 rounded-lg font-bold transition-all ${
                  onboardingTab === 'JOIN' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                🔑 Join Existing Club
              </button>
            </div>

            {onboardingTab === 'CREATE' ? (
              <form onSubmit={handleCreateClub} className="space-y-3 pt-1">
                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Club Name</label>
                  <input
                    type="text"
                    value={newClubName}
                    onChange={(e) => setNewClubName(e.target.value)}
                    placeholder="e.g. Geelong Cricket Club"
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white font-semibold"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Club Abbreviation (Tag)</label>
                  <input
                    type="text"
                    value={newClubAbbr}
                    onChange={(e) => setNewClubAbbr(e.target.value)}
                    placeholder="e.g. UTSC"
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white font-mono uppercase font-bold"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Club Invite Code</label>
                  <input
                    type="text"
                    value={newClubCode}
                    onChange={(e) => setNewClubCode(e.target.value)}
                    placeholder="e.g. UTSC123"
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white font-mono uppercase font-bold"
                  />
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-[11px] text-slate-400 leading-relaxed">
                  ℹ️ When creating a club, your role will automatically default to <strong>Admin</strong>.
                </div>

                <button
                  type="submit"
                  className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs py-3 rounded-xl transition-all shadow mt-2"
                >
                  Create club
                </button>
              </form>
            ) : (
              <form onSubmit={handleJoinClub} className="space-y-3 pt-1">
                {onboardingError && (
                  <div className="bg-rose-500/10 border border-rose-500/30 text-rose-400 p-3 rounded-xl text-xs font-bold text-center">
                    ⚠️ {onboardingError}
                  </div>
                )}

                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Enter Club Invite Code</label>
                  <input
                    type="text"
                    value={joinClubCode}
                    onChange={(e) => { setJoinClubCode(e.target.value); setOnboardingError(''); }}
                    placeholder="e.g. MCC or ODCC"
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white font-mono uppercase font-bold text-center tracking-widest text-emerald-400 text-sm"
                  />
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-[11px] text-slate-400 leading-relaxed">
                  ℹ️ When joining via invite code, your role defaults to <strong>Player</strong> and you will be unassigned from squads until an admin places you.
                </div>

                <button
                  type="submit"
                  className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs py-3 rounded-xl transition-all shadow mt-2"
                >
                  Join club
                </button>
              </form>
            )}

          </div>
        </div>
      )}

      {/* MODAL: WORKLOAD VERIFICATION */}
      {completionTarget && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="font-extrabold text-base text-white">
                ✓ Verify & Log Workload
              </h3>
              <button onClick={() => setCompletionTarget(null)} className="text-slate-400 hover:text-white font-bold text-xs">
                ✕ Cancel
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Completed Session</span>
                <span className="font-bold text-white text-sm">{completionTarget.title}</span>
              </div>

              <div>
                <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Actual Deliveries Bowled</label>
                <input
                  type="number"
                  value={actualBalls}
                  onChange={(e) => setActualBalls(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white"
                />
              </div>

              <div>
                <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Perceived Exertion (RPE 1-10)</label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={actualRPE}
                  onChange={(e) => setActualRPE(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white"
                />
              </div>

              <div>
                <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Post-Session Soreness (1-10)</label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={actualSoreness}
                  onChange={(e) => setActualSoreness(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white"
                />
              </div>

              <button
                onClick={async () => {
                  try {
                    const logData = {
                      userId: currentHuman.uid,
                      // Club sessions are logged under their club so the squad
                      // health matrix includes them; personal sessions stay private.
                      clubId: completionTarget.clubId || 'club-personal',
                      planId: completionTarget.id,
                      scope: completionTarget.clubId ? 'CLUB' : 'PERSONAL',
                      // Counts on the day of the session, not the day it was verified.
                      date: completionTarget.date || todayFormatted,
                      balls: Number(actualBalls),
                      rpe: Number(actualRPE),
                      soreness: Number(actualSoreness),
                      type: 'Verified Session',
                      notes: 'Completed "' + completionTarget.title + '"',
                      createdAt: new Date().toISOString()
                    };
                    
                    await addDoc(collection(db, 'logs'), logData);
                    setCompletionTarget(null);
                    triggerNotify('Logged ' + actualBalls + ' deliveries directly to Cloud Firestore ACWR engine! ✓', 'success');
                  } catch (err) {
                    console.error("CRITICAL ERROR logging workload to Firestore:", err);
                  }
                }}
                className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs py-3 rounded-xl transition-all shadow mt-2"
              >
                Confirm & Update Cloud ACWR Engine ✓
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}