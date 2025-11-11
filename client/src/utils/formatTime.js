export const formatTime = (iso) => {
  if (!iso) return "";
  const date = new Date(iso);
  return `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;
};
