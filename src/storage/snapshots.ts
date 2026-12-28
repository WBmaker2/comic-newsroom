import type { ComicProject, ProjectSnapshot } from '../domain/types';
import { newId } from '../domain/elements';
import {
  deleteProjectSnapshot,
  deleteSnapshotsForProject,
  listProjectSnapshots,
  putProjectSnapshot,
} from './idb';

export const SNAPSHOT_LIMIT = 3;
export const SNAPSHOT_INTERVAL_MS = 15_000;

export interface RecordSnapshotOptions {
  /** true면 간격과 상관없이 새 복원 지점을 만든다. */
  force?: boolean;
  now?: number;
  minIntervalMs?: number;
  max?: number;
}

/**
 * 프로젝트별 최근 복원 지점을 최대 3개 유지한다.
 * 새 지점은 minIntervalMs(기본 15초) 간격으로 만들고, 간격 안의 저장은 가장 최근 지점을 갱신한다.
 * createdAt(지점 시각)은 유지하므로 15초가 지나면 다음 저장에서 새 지점이 생긴다.
 */
export async function recordProjectSnapshot(
  project: ComicProject,
  options: RecordSnapshotOptions = {},
): Promise<ProjectSnapshot[]> {
  const now = options.now ?? Date.now();
  const minIntervalMs = options.minIntervalMs ?? SNAPSHOT_INTERVAL_MS;
  const max = Math.max(1, options.max ?? SNAPSHOT_LIMIT);
  const existing = (await listProjectSnapshots(project.id)).sort(
    (a, b) => b.createdAt - a.createdAt || b.updatedAt - a.updatedAt,
  );
  const copy = JSON.parse(JSON.stringify(project)) as ComicProject;
  const newest = existing[0];

  if (newest && !options.force && now - newest.createdAt < minIntervalMs) {
    if (JSON.stringify(newest.project) === JSON.stringify(copy)) return existing;
    const updated: ProjectSnapshot = {
      ...newest,
      updatedAt: now,
      project: copy,
    };
    await putProjectSnapshot(updated);
    return [updated, ...existing.slice(1)].sort((a, b) => b.createdAt - a.createdAt);
  }

  const created: ProjectSnapshot = {
    id: newId(),
    projectId: project.id,
    createdAt: now,
    updatedAt: now,
    project: copy,
  };
  await putProjectSnapshot(created);
  const all = [created, ...existing].sort((a, b) => b.createdAt - a.createdAt);
  const extra = all.slice(max);
  for (const old of extra) {
    await deleteProjectSnapshot(old.id);
  }
  return all.slice(0, max);
}

export async function getProjectSnapshots(projectId: string): Promise<ProjectSnapshot[]> {
  const snapshots = await listProjectSnapshots(projectId);
  return snapshots.sort((a, b) => b.createdAt - a.createdAt || b.updatedAt - a.updatedAt);
}

export async function deleteProjectSnapshots(projectId: string): Promise<void> {
  await deleteSnapshotsForProject(projectId);
}
