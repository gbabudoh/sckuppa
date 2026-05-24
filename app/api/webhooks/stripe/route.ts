import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { safeQuery } from '@/lib/db';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'mock_stripe_key', {
  apiVersion: '2025-01-27' as any,
});

const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

export async function POST(req: Request) {
  const sig = req.headers.get('stripe-signature');
  const body = await req.text();
  let event: Stripe.Event;

  try {
    if (!sig || !endpointSecret) {
      console.warn('⚠️ Stripe Webhook signature verification bypassed (keys missing in env).');
      // Graceful fallback for local development testing
      const parsedBody = JSON.parse(body);
      event = parsedBody as Stripe.Event;
    } else {
      event = stripe.webhooks.constructEvent(body, sig, endpointSecret);
    }
  } catch (err: any) {
    console.error(`❌ Webhook Error: ${err.message}`);
    return NextResponse.json({ error: `Webhook Error: ${err.message}` }, { status: 400 });
  }

  // Handle billing fulfillment
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;
    const meta = session.metadata;

    if (meta) {
      const { type, userId } = meta;

      if (type === 'subscription' && userId) {
        const stripeCustomerId = session.customer as string;
        const stripeSubscriptionId = session.subscription as string;

        try {
          await safeQuery(
            `UPDATE users 
             SET subscription_status = 'active', 
                 stripe_customer_id = $1, 
                 stripe_subscription_id = $2, 
                 tier_price = 3.00 
             WHERE id = $3`,
            [stripeCustomerId, stripeSubscriptionId, parseInt(userId)]
          );
          console.log(`✅ Subscription activated for user ID: ${userId}`);
        } catch (dbErr) {
          console.error('❌ Failed to update user subscription status in DB:', dbErr);
          return NextResponse.json({ error: 'Database update failed' }, { status: 500 });
        }
      } else if (type === 'conference' && userId) {
        const { roomName, inviteeCount } = meta;
        const maxParticipants = parseInt(inviteeCount) + 1; // Host + guest seats

        try {
          // Register the pre-paid conference room setting in the meetings table
          await safeQuery(
            `INSERT INTO meetings (room_name, host_id, is_conference, max_participants, started_at) 
             VALUES ($1, $2, TRUE, $3, CURRENT_TIMESTAMP)
             ON CONFLICT (room_name) 
             DO UPDATE SET is_conference = TRUE, max_participants = EXCLUDED.max_participants`,
            [roomName, parseInt(userId), maxParticipants]
          );
          
          // Also automatically initialize a blank record in script_notes so that the Whisper worker
          // can append to it directly without conflict.
          await safeQuery(
            `INSERT INTO script_notes (room_name, user_id, transcript) 
             VALUES ($1, $2, '')
             ON CONFLICT (room_name) DO NOTHING`,
            [roomName, parseInt(userId)]
          );

          console.log(`✅ Pre-paid conference room configured: ${roomName} (${maxParticipants} max participants)`);
        } catch (dbErr) {
          console.error('❌ Failed to register conference meeting in DB:', dbErr);
          return NextResponse.json({ error: 'Database meeting insert failed' }, { status: 500 });
        }
      }
    }
  }

  return NextResponse.json({ received: true });
}
