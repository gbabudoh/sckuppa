import { NextResponse } from 'next/server';
import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { safeQuery } from '@/lib/db';

const LIVEKIT_HOST = process.env.LIVEKIT_HOST || 'http://localhost:7880';
const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY || 'devkey';
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET || 'secret';

// Use active room service to remotely disconnect rooms
const roomService = new RoomServiceClient(LIVEKIT_HOST, LIVEKIT_API_KEY, LIVEKIT_API_SECRET);

export async function POST(req: Request) {
  try {
    const { email, roomName, identity } = await req.json();

    if (!email || !roomName || !identity) {
      return NextResponse.json({ error: 'Missing email, roomName, or identity parameter.' }, { status: 400 });
    }

    // 1. Fetch user subscription status
    let userRes = await safeQuery(
      'SELECT id, subscription_status FROM users WHERE email = $1',
      [email]
    );

    let userId: number;
    let subscriptionStatus = 'free';

    if (userRes.rows.length === 0) {
      // Auto-register user as free tier if they do not exist
      const newUser = await safeQuery(
        'INSERT INTO users (email, subscription_status) VALUES ($1, \'free\') RETURNING id, subscription_status',
        [email]
      );
      userId = newUser.rows[0].id;
      subscriptionStatus = 'free';
    } else {
      userId = userRes.rows[0].id;
      subscriptionStatus = userRes.rows[0].subscription_status;
    }

    // 2. Default: Free tier limits (30 minutes)
    let maxAllowedSeconds = 30 * 60; // 1800 seconds
    let isFreeUser = subscriptionStatus === 'free';

    // 3. Check for Premium or Paid Conferences
    if (!isFreeUser) {
      // Premium Tier enjoys 24 hours of call time
      maxAllowedSeconds = 24 * 60 * 60;
    } else {
      // Check if this specific room was paid for as a per-seat Paid Conference
      const confRes = await safeQuery(
        'SELECT max_participants FROM meetings WHERE room_name = $1 AND is_conference = TRUE',
        [roomName]
      );
      if (confRes.rows.length > 0) {
        isFreeUser = false; // Bypass the 30-min timer
        maxAllowedSeconds = 4 * 60 * 60; // 4 hours for one-off conferences
        console.log(`ℹ️ Paid conference room detected: ${roomName}. Bypassing 30-minute countdown.`);
      }
    }

    // 4. Log the meeting session if it doesn't already exist
    await safeQuery(
      `INSERT INTO meetings (room_name, host_id, is_conference, max_participants, started_at)
       VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
       ON CONFLICT (room_name) DO NOTHING`,
      [roomName, userId, isFreeUser ? false : true, isFreeUser ? 2 : 100]
    );

    // Automatically ensure a blank script_notes entry exists for recording transcriptions
    await safeQuery(
      `INSERT INTO script_notes (room_name, user_id, transcript)
       VALUES ($1, $2, '')
       ON CONFLICT (room_name) DO NOTHING`,
      [roomName, userId]
    );

    // 5. Generate LiveKit Access Token
    const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
      identity: identity,
      ttl: maxAllowedSeconds, // Enforces absolute token expiration (first security layer)
    });

    at.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
    });

    const token = await at.toJwt();

    // 6. If host is on Free Tier, launch the second layer: remote room deletion timeout
    // We only trigger this for the host's generation session to prevent duplicate timers from guests
    const isHost = identity === email;
    if (isFreeUser && isHost) {
      console.log(`⏱️ Setting up 30-minute background teardown callback for room: ${roomName}`);
      setTimeout(async () => {
        try {
          const activeRooms = await roomService.listRooms([roomName]);
          if (activeRooms.length > 0) {
            await roomService.deleteRoom(roomName);
            console.log(`🚨 Soft disconnect: 30-minute free room limit reached. Terminated room: ${roomName}`);
          }
        } catch (timerErr) {
          console.error('❌ Room termination timeout failure:', timerErr);
        }
      }, 30 * 60 * 1000); // 30-minute delay
    }

    return NextResponse.json({ token });
  } catch (error: any) {
    console.error('LiveKit token generation error:', error);
    return NextResponse.json({ error: error.message || 'Token generation failed.' }, { status: 500 });
  }
}
