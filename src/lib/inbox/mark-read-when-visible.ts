/**
 * Mark the open chat as read, once someone can actually see it. A chat
 * left open in a background tab would otherwise give the customer blue
 * ticks for messages nobody has looked at. Returns a cleanup function.
 */
export function markReadWhenVisible(conversationId: string): () => void {
  const run = () => {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', run);
    fetch(`/api/conversations/${conversationId}/read`, { method: 'POST' })
      .then((res) => {
        // 403: viewers read along without marking anything as read.
        if (!res.ok && res.status !== 403) {
          console.error('Failed to mark the conversation as read:', res.status);
        }
      })
      .catch((err) =>
        console.error('Failed to mark the conversation as read:', err)
      );
  };
  document.addEventListener('visibilitychange', run);
  run();
  return () => document.removeEventListener('visibilitychange', run);
}
