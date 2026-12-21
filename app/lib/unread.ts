import AsyncStorage from '@react-native-async-storage/async-storage';

// shortcut: "read" is remembered per phone, not per account; move to a table if people use two devices.
const key = (taskId: string) => `beezly:read:${taskId}`;

/** Highest message id seen in this task's chat on this phone (0 = none). */
export async function lastRead(taskId: string): Promise<number> {
  return Number(await AsyncStorage.getItem(key(taskId)).catch(() => null)) || 0;
}

export async function markRead(taskId: string, messageId: number): Promise<void> {
  if (messageId > (await lastRead(taskId))) await AsyncStorage.setItem(key(taskId), String(messageId)).catch(() => {});
}
