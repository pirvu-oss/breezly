import type { LocationObject } from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { sendPoints, WALK_TASK } from '@/lib/walk';

// Must run at startup, outside any component: the OS wakes the app with new fixes while the phone is locked.
TaskManager.defineTask<{ locations: LocationObject[] }>(WALK_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  await sendPoints(data.locations);
});
