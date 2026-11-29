// src/engine/hitCounter.js

// নিচের NAMESPACE-এর জায়গায় আপনার নিজের ইউনিক কোনো নাম দিন (যাতে অন্য কারো কাউন্টারের সাথে না মিলে)
const NAMESPACE = 'shibli-noman-fx991ex-calc';
const KEY = 'total-visitors';
const LOCAL_KEY = 'fx991ex_total_hits_cache';
const SESSION_KEY = 'fx991ex_session_counted';

// পেজটি রিলোড (Refresh) হয়েছে কিনা তা যাচাই করার হেল্পার
function isPageReload() {
  try {
    const navEntries = performance.getEntriesByType('navigation');
    if (navEntries && navEntries.length > 0) {
      const type = navEntries[0].type;
      return type === 'reload' || type === 'back_forward';
    }
    if (performance.navigation) {
      return performance.navigation.type === 1 || performance.navigation.type === 2;
    }
  } catch {}
  return false;
}

// লিঙ্কে ক্লিক করে বা ইনস্টল করা অ্যাপ আইকনে ট্যাপ করে ঢুকলেই কেবল ১ কাউন্ট বাড়াবে
export async function recordVisit() {
  const alreadyCounted = sessionStorage.getItem(SESSION_KEY) === '1';
  const reloaded = isPageReload();

  // রিলোড করলে বা একই সেশনে থাকলে কাউন্টার বাড়বে না
  const shouldIncrement = !alreadyCounted && !reloaded;

  const endpoint = shouldIncrement
    ? `https://api.counterapi.dev/v1/${NAMESPACE}/${KEY}/up`
    : `https://api.counterapi.dev/v1/${NAMESPACE}/${KEY}`;

  try {
    const res = await fetch(endpoint);
    if (!res.ok) throw new Error('Network error');
    const data = await res.json();
    const count = typeof data.count === 'number' ? data.count : 1;
    localStorage.setItem(LOCAL_KEY, String(count));
    sessionStorage.setItem(SESSION_KEY, '1');
    return count;
  } catch {
    // ইন্টারনেট অফ থাকলে বা API সাময়িক ডাউন থাকলে লোকাল ক্যাশ দেখাবে
    const cached = parseInt(localStorage.getItem(LOCAL_KEY) || '0', 10);
    const fallback = shouldIncrement ? cached + 1 : Math.max(1, cached);
    localStorage.setItem(LOCAL_KEY, String(fallback));
    sessionStorage.setItem(SESSION_KEY, '1');
    return fallback;
  }
}

// সর্বশেষ সেভ থাকা সংখ্যা রিটার্ন করবে
export function getCachedHits() {
  return parseInt(localStorage.getItem(LOCAL_KEY) || '1', 10);
}