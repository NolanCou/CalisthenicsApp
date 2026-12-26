import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Request } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  const compiledPath = fileURLToPath(
    new URL('../../firebase/firebase-applet-config.json', import.meta.url),
  );
  const sourcePath = fileURLToPath(
    new URL('../firebase/firebase-applet-config.json', import.meta.url),
  );
  const configPath = existsSync(compiledPath) ? compiledPath : sourcePath;
  const raw = readFileSync(configPath, 'utf8');
  return JSON.parse(raw) as FirebaseAppletConfig;
}

const config = loadFirebaseAppletConfig();

export const adminApp =
  getApps().length > 0
    ? getApp()
    : initializeApp({
        projectId: config.projectId,
      });

export const adminAuth = getAuth(adminApp);

export const adminDb = getFirestore(adminApp, config.firestoreDatabaseId);

export async function verifyBearerToken(
  req: Request,
): Promise<DecodedIdToken | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    return null;
  }
  try {
    return await adminAuth.verifyIdToken(idToken);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn('Token verification failed:', message);
    return null;
  }
}
