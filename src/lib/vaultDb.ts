import type { AccountVault } from '../types/reel';

const DB_NAME = 'InstaOneVaultDB_v1';
const ACTIVE_ACCOUNT_KEY = 'instaone_active_vault_v1';
const STORE_NAME = 'account_vaults';

function openVaultDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'accountKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function getActiveAccountKey(): string {
  try {
    return localStorage.getItem(ACTIVE_ACCOUNT_KEY) || '';
  } catch {
    return '';
  }
}

export function setActiveAccountKey(accountKey: string): void {
  try {
    if (accountKey) {
      localStorage.setItem(ACTIVE_ACCOUNT_KEY, accountKey);
    } else {
      localStorage.removeItem(ACTIVE_ACCOUNT_KEY);
    }
  } catch {
    // ignore storage quota/privacy mode errors
  }
}

export async function saveAccountVault(vault: AccountVault): Promise<void> {
  const db = await openVaultDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(vault);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  setActiveAccountKey(vault.accountKey);
}

export async function loadAccountVault(accountKey: string): Promise<AccountVault | null> {
  if (!accountKey) return null;
  const db = await openVaultDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(accountKey);
    req.onsuccess = () => resolve((req.result as AccountVault) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function listSavedVaults(): Promise<AccountVault[]> {
  try {
    const db = await openVaultDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const list = ((req.result as AccountVault[]) || []).sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function deleteAccountVault(accountKey: string): Promise<void> {
  const db = await openVaultDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(accountKey);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  if (getActiveAccountKey() === accountKey) {
    setActiveAccountKey('');
  }
}

export async function purgeAllVaults(): Promise<void> {
  try {
    const db = await openVaultDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    setActiveAccountKey('');
  }
}
