/** Moves the video the author has just published to the top of the feed order. */
export function putFirst(order: string[], id: string | null): string[] {
  if (!id || !order.includes(id)) return order;
  return [id, ...order.filter((item) => item !== id)];
}
