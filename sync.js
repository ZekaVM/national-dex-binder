// ============================================================
// SYNC - keeps the collection in Firestore, in one document per account.
//
// The browser copy always comes first, so the site works offline. When
// there is a connection both sides are merged card by card and the newest
// change wins.
// ============================================================
const Sync = (() => {
    const SDK = 'https://www.gstatic.com/firebasejs/13.5.1';
    const PUSH_DELAY = 800;

    // off | loading | signed-out | saving | synced | offline | error
    let status = typeof FIREBASE_CONFIG === 'object' && FIREBASE_CONFIG ? 'loading' : 'off';
    let message = '';
    let user = null;
    let fb = null;
    let ref = null;
    let stopListening = null;
    let pushTimer = null;
    let pushing = false;
    let pushAgain = false;
    const listeners = [];

    function setStatus(next, text = '') {
        status = next;
        message = text;
        listeners.forEach(fn => fn());
    }

    function parseRemote(snapshot) {
        if (!snapshot.exists()) return {};
        // If this ever fails we stop, instead of overwriting the cloud copy.
        return Store.cleanCards(JSON.parse(snapshot.data().data));
    }

    function fail(err) {
        console.error(err);
        const code = (err && err.code) || '';
        if (code.includes('unavailable') || !navigator.onLine) {
            setStatus('offline');
        } else if (code.includes('permission-denied')) {
            setStatus('error', 'The database refused access. Check the rules in firestore.rules.');
        } else {
            setStatus('error', `Sync failed (${code || err.message}). Your changes are safe in this browser.`);
        }
    }

    async function load() {
        if (fb) return true;
        try {
            const [app, auth, store] = await Promise.all([
                import(`${SDK}/firebase-app.js`),
                import(`${SDK}/firebase-auth.js`),
                import(`${SDK}/firebase-firestore.js`)
            ]);
            const instance = app.initializeApp(FIREBASE_CONFIG);
            fb = { ...auth, ...store, auth: auth.getAuth(instance), db: store.getFirestore(instance) };
            fb.onAuthStateChanged(fb.auth, onUser);
            return true;
        } catch (err) {
            fail(err);
            return false;
        }
    }

    function onUser(nextUser) {
        if (stopListening) stopListening();
        stopListening = null;
        clearTimeout(pushTimer);
        ref = null;
        user = nextUser;
        if (!user) {
            setStatus('signed-out');
            return;
        }

        // Someone else's collection is in this browser: never mix the two.
        const owner = Store.owner();
        if (owner && owner !== user.uid) {
            const ok = confirm('This browser has the collection of another account. Replace it with yours?');
            if (!ok) {
                fb.signOut(fb.auth);
                return;
            }
            Store.replaceAll({}, 'cloud');
        }
        Store.setOwner(user.uid);
        setStatus('saving');
        ref = fb.doc(fb.db, 'binders', user.uid);
        listen();
    }

    function listen() {
        if (stopListening) stopListening();
        stopListening = fb.onSnapshot(ref, { includeMetadataChanges: true }, snapshot => {
            if (snapshot.metadata.fromCache) {
                if (!navigator.onLine) setStatus('offline');
                return;
            }
            try {
                const remote = parseRemote(snapshot);
                Store.mergeIn(remote, 'cloud');
                if (Store.differs(Store.all(), remote)) schedulePush();
                else if (!pushing) setStatus('synced');
            } catch (err) {
                fail(err);
            }
        }, err => {
            stopListening = null;
            fail(err);
        });
    }

    function schedulePush(delay = PUSH_DELAY) {
        if (!ref) return;
        setStatus(navigator.onLine ? 'saving' : 'offline');
        clearTimeout(pushTimer);
        pushTimer = setTimeout(push, delay);
    }

    async function push() {
        if (!ref) return;
        if (pushing) {
            pushAgain = true;
            return;
        }
        pushing = true;
        const target = ref;
        try {
            const merged = await fb.runTransaction(fb.db, async tx => {
                const remote = parseRemote(await tx.get(target));
                const result = Store.merge(remote, Store.all());
                if (Store.differs(result, remote)) {
                    tx.set(target, {
                        v: 2,
                        data: JSON.stringify(result),
                        updatedAt: fb.serverTimestamp()
                    });
                }
                return result;
            });
            if (target === ref) {
                Store.mergeIn(merged, 'cloud');
                if (!Store.differs(Store.all(), merged)) setStatus('synced');
                else pushAgain = true;
            }
        } catch (err) {
            if (target === ref) fail(err);
        } finally {
            pushing = false;
            if (pushAgain) {
                pushAgain = false;
                schedulePush();
            }
        }
    }

    async function retry() {
        if (status === 'off') return;
        if (!(await load()) || !ref) return;
        if (!stopListening) listen();
        schedulePush(0);
    }

    async function signIn() {
        // Keep the popup in the same tap, or browsers block it.
        if (!fb) {
            if (await load()) setStatus('signed-out', 'Ready. Tap the button again to sign in.');
            return;
        }
        try {
            await fb.signInWithPopup(fb.auth, new fb.GoogleAuthProvider());
        } catch (err) {
            const code = err.code || '';
            if (code.includes('popup-closed') || code.includes('cancelled-popup')) return;
            if (code.includes('popup-blocked')) {
                setStatus('signed-out', 'The browser blocked the sign-in window. Allow pop-ups and try again.');
            } else if (code.includes('unauthorized-domain')) {
                setStatus('signed-out', `Add ${location.hostname} to the authorized domains in Firebase Authentication.`);
            } else {
                setStatus('signed-out', `Could not sign in (${code || err.message}).`);
            }
        }
    }

    Store.onChange(source => {
        if (source === 'edit') schedulePush();
    });
    window.addEventListener('online', retry);
    window.addEventListener('offline', () => { if (ref) setStatus('offline'); });

    if (status === 'loading') load();

    return {
        status: () => status,
        message: () => message,
        user: () => user,
        onChange: fn => listeners.push(fn),
        signIn,
        signOut: () => fb && fb.signOut(fb.auth),
        retry
    };
})();
