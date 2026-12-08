export const CATEGORY_LABELS: Record<string, string> = {
  power_tools: "Power Tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  hand_tools: "Hand Tools",
  other: "Other",
};

export const CONDITION_LABELS: Record<string, string> = {
  like_new: "Like New",
  good: "Good",
  fair: "Fair",
};

export function formatRelativeTime(timestampMs?: number): string | null {
  if (!timestampMs) return null;
  const diffMs = Date.now() - timestampMs;
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours > 1 ? "s" : ""} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days > 1 ? "s" : ""} ago`;
}
