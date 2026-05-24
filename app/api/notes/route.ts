import { NextResponse } from 'next/server';
import { safeQuery } from '@/lib/db';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const roomName = searchParams.get('roomName');

    if (!roomName) {
      return NextResponse.json({ error: 'Missing roomName parameter.' }, { status: 400 });
    }

    const res = await safeQuery(
      'SELECT transcript FROM script_notes WHERE room_name = $1',
      [roomName]
    );

    const transcript = res.rows[0]?.transcript || '';
    return NextResponse.json({ transcript });
  } catch (error: any) {
    console.error('Error fetching live transcript notes:', error);
    return NextResponse.json({ error: error.message || 'Failed to retrieve notes.' }, { status: 500 });
  }
}
