// Optional cloud sync: sign in with Google and workouts are saved to Firestore
// (the same Firebase project as ProgOVLD, under users/{uid}/kaitlynLifts).
// Without signing in, the app keeps working on the phone alone.
import {
  initializeApp, getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect,
  getRedirectResult, signOut, initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, setDoc, deleteDoc, onSnapshot,
} from './vendor/firebase.js';

// Public by design; access is protected by ProgOVLD's firestore.rules (each user reads and writes only users/{uid}/...).
const firebaseConfig = {
  apiKey: 'AIzaSyBQgi_sjvyVDcdY45R8tHIi8Kks76lFq3o',
  // Sign-in runs through this app's own domain (see vercel.json) so it works in iOS Safari and the installed app.
  authDomain: location.hostname.endsWith('vercel.app') ? location.host : 'progovld.firebaseapp.com',
  projectId: 'progovld',
  storageBucket: 'progovld.firebasestorage.app',
  messagingSenderId: '624586971048',
  appId: '1:624586971048:web:78a89451597c477960af9d',
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
// Persistent cache: sets logged with no signal stay on the phone and sync later.
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
const A = window.liftsApp;
const report = (e) => { console.error('Sync problem', e); A.syncError(e); };
const clean = (v) => JSON.parse(JSON.stringify(v));

let col = null, unsub = null, unsubP = null, pdoc = null, pTimer = null;
const timers = {};

window.liftsSync = {
  async signIn() {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(auth, provider);
    } catch (e) {
      const code = e && e.code;
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-environment') await signInWithRedirect(auth, provider);
      else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') throw e;
    }
  },
  signOut: () => signOut(auth),
  // Called by the app after a session changes locally (null session = deleted).
  push(k) {
    if (!col) return;
    clearTimeout(timers[k]);
    timers[k] = setTimeout(() => {
      delete timers[k];
      const s = A.get(k);
      (s && A.hasData(s) ? setDoc(doc(col, k), clean({ ...s, synced: true })) : deleteDoc(doc(col, k))).catch(report);
    }, 600);
  },
  busy: (k) => k in timers,
  // Profile (split edits, notes, bodyweight, settings) is one document.
  pushProfile() {
    if (!pdoc) return;
    clearTimeout(pTimer);
    pTimer = setTimeout(() => { pTimer = null; setDoc(pdoc, clean(A.getProfile())).catch(report); }, 800);
  },
};

getRedirectResult(auth).catch(report);

onAuthStateChanged(auth, (u) => {
  if (unsub) { unsub(); unsub = null; }
  if (unsubP) { unsubP(); unsubP = null; }
  if (!u) { col = null; pdoc = null; A.syncState(null); return; }
  pdoc = doc(db, 'users', u.uid, 'kaitlynLiftsMeta', 'profile');
  unsubP = onSnapshot(pdoc, (snap) => {
    if (snap.metadata.fromCache || pTimer) return;
    if (A.applyProfile(snap.exists() ? snap.data() : null)) window.liftsSync.pushProfile();
  }, report);
  col = collection(db, 'users', u.uid, 'kaitlynLifts');
  let confirmed = false;
  A.syncState({ name: u.displayName || u.email || 'Google account', pending: true, confirmed: false });
  unsub = onSnapshot(col, { includeMetadataChanges: true }, (snap) => {
    const remote = {};
    for (const d of snap.docs) remote[d.id] = d.data();
    const first = !confirmed && !snap.metadata.fromCache;
    if (!snap.metadata.fromCache) confirmed = true;
    const toPush = A.applyRemote(remote, first);
    for (const k of toPush) window.liftsSync.push(k);
    A.syncState({ name: u.displayName || u.email || 'Google account', pending: snap.metadata.hasPendingWrites || toPush.length > 0, confirmed });
  }, report);
});

A.syncReady();
