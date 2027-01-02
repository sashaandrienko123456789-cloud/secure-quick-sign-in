export type ChatPeer = { id: string; username: string; display_name: string; avatar_url: string | null };

export type ChatMessageRow = {
  id: string;
  body: string;
  video_id?: string | null;
  created_at: string;
  sender_id: string;
  recipient_id: string;
  sender: ChatPeer | null;
  recipient: ChatPeer | null;
};

export type Conversation = { peer: ChatPeer; lastBody: string; lastAt: string; fromMe: boolean; lastIsVideo: boolean };

/** The other person in a message, as seen by the user. */
export function peerIdOf(row: { sender_id: string; recipient_id: string }, myId: string): string {
  return row.sender_id === myId ? row.recipient_id : row.sender_id;
}

/**
 * Messages the user still sees. Deleting a chat hides everything written in it up to that moment
 * for the user who deleted it; messages that arrive later start the chat again.
 */
export function withoutDeletedChats<Row extends { sender_id: string; recipient_id: string; created_at: string }>(rows: Row[], myId: string, deletedAt: Map<string, string>): Row[] {
  return rows.filter((row) => {
    const deleted = deletedAt.get(peerIdOf(row, myId));
    return !deleted || Date.parse(row.created_at) > Date.parse(deleted);
  });
}

/** One row per person the user has talked to, showing the newest message, newest chat first. */
export function groupConversations(rows: ChatMessageRow[], myId: string): Conversation[] {
  const byPeer = new Map<string, Conversation>();
  for (const row of rows) {
    const fromMe = row.sender_id === myId;
    const peer = fromMe ? row.recipient : row.sender;
    if (!peer) continue;
    const known = byPeer.get(peer.id);
    if (known && Date.parse(known.lastAt) >= Date.parse(row.created_at)) continue;
    byPeer.set(peer.id, { peer, lastBody: row.body, lastAt: row.created_at, fromMe, lastIsVideo: Boolean(row.video_id) });
  }
  return [...byPeer.values()].sort((a, b) => Date.parse(b.lastAt) - Date.parse(a.lastAt));
}
