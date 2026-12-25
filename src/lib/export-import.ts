import {
  FullExportBackupSchema,
  type FullExportBackup,
} from '../domain/schemas.js';

export type ExportBackupInput = Omit<
  FullExportBackup,
  'schemaVersion' | 'exportedAt'
>;

export function buildExportBackup(data: ExportBackupInput): string {
  const payload: FullExportBackup = FullExportBackupSchema.parse({
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    ...data,
  });
  return JSON.stringify(payload, null, 2);
}

export function parseImportBackup(rawJson: string): FullExportBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error(
      'Le fichier JSON est invalide ou corrompu. Vérifie qu’il s’agit bien d’une sauvegarde exportée.',
    );
  }

  const result = FullExportBackupSchema.safeParse(parsed);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    const pathLabel =
      firstIssue && firstIssue.path.length > 0
        ? firstIssue.path.join('.')
        : 'racine';
    throw new Error(
      `Format de sauvegarde incompatible (${pathLabel} : ${firstIssue?.message ?? 'structure invalide'}).`,
    );
  }

  return result.data;
}
