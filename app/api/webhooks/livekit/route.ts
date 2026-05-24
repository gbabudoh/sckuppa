import { NextResponse } from 'next/server';
import { WebhookReceiver } from 'livekit-server-sdk';
import { safeQuery } from '@/lib/db';
import { sendTranscript } from '@/app/actions/sendTranscript';

const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY || 'devkey';
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET || 'secret';

const receiver = new WebhookReceiver(LIVEKIT_API_KEY, LIVEKIT_API_SECRET);

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get('Authorization');
    const rawBody = await req.text();

    let event: any;

    if (!authHeader) {
      console.warn('⚠️ LiveKit Webhook received without Authorization header. Processing as unauthenticated local mock.');
      event = JSON.parse(rawBody);
    } else {
      // Validate that the event genuinely originated from your LiveKit server instance
      event = await receiver.receive(rawBody, authHeader);
    }

    const eventName = event.event || event.type;
    const roomName = event.room?.name || event.room?.roomName;

    console.log(`📡 LiveKit Webhook received event: "${eventName}" for room: "${roomName}"`);

    // Capture the moment all participants drop out and the server closes the room
    if (eventName === 'room_finished' && roomName) {
      // 1. Log connection completion timestamp into meetings
      await safeQuery(
        'UPDATE meetings SET ended_at = CURRENT_TIMESTAMP WHERE room_name = $1 AND ended_at IS NULL',
        [roomName]
      );
      console.log(`✅ Logged meeting completion timestamp for room: ${roomName}`);

      // 2. Fetch the host's email to automatically route the transcript
      const roomRes = await safeQuery(
        `SELECT u.email, m.room_name 
         FROM meetings m
         JOIN users u ON m.host_id = u.id
         WHERE m.room_name = $1`,
        [roomName]
      );

      if (roomRes.rows.length > 0) {
        const hostEmail = roomRes.rows[0].email;
        console.log(`📧 Auto-triggering Script-Note email for room "${roomName}" to host: ${hostEmail}`);
        
        // Non-blocking trigger of nodemailer dispatch
        sendTranscript(roomName, hostEmail)
          .then((res) => {
            console.log(`📫 Auto-email dispatch result:`, res);
          })
          .catch((err) => {
            console.error(`❌ Auto-email dispatch failed:`, err);
          });
      } else {
        console.warn(`⚠️ Could not locate a host email record for ended room: ${roomName}`);
      }
    }

    return NextResponse.json({ processed: true });
  } catch (err: any) {
    console.error('❌ LiveKit Webhook error:', err.message);
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
