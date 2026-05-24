import os
import asyncio
import psycopg2
from livekit import agents, rtc
from livekit.plugins import whisper
from dotenv import load_dotenv

# Load local environment parameters
load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/sckuppa")

print("🔌 Establishing background connection pool to PostgreSQL...")
try:
    db_conn = psycopg2.connect(DATABASE_URL)
    db_cursor = db_conn.cursor()
    print("✅ Successfully established connection pool.")
except Exception as err:
    print(f"❌ Failed to connect to PostgreSQL: {err}")
    db_conn = None
    db_cursor = None

async def entrypoint(ctx: agents.JobContext):
    # Auto-subscribe strictly to incoming audio tracks to minimize server network overhead
    await ctx.connect(auto_subscribe=agents.AutoSubscribe.AUDIO_ONLY)
    print(f"📡 AI Agent connected to calling channel: {ctx.room.name}")

    # Use a localized Whisper model executing entirely inside server memory
    # You can change to 'base', 'small', 'medium', or 'large-v3' depending on your hardware limits
    print("🤖 Initializing server-side Faster-Whisper AI engine (base model)...")
    stt_engine = whisper.STT(model="base")
    print("✅ Whisper AI engine initialized.")

    @ctx.room.on("track_subscribed")
    def on_track_subscribed(track: rtc.Track, publication: rtc.TrackPublication, participant: rtc.RemoteParticipant):
        if track.kind == rtc.TrackKind.KIND_AUDIO:
            print(f"🎙️ Subscribed to audio track from participant: {participant.identity}")
            asyncio.create_task(
                transcribe_audio_stream(
                    room_name=ctx.room.name,
                    speaker_identity=participant.identity,
                    track=track,
                    stt_engine=stt_engine
                )
            )

async def transcribe_audio_stream(room_name: str, speaker_identity: str, track: rtc.Track, stt_engine: whisper.STT):
    audio_stream = rtc.AudioStream(track)
    
    # Process incoming chunks directly inside machine learning local pipeline
    async for speech_event in stt_engine.stream_transcribe(audio_stream):
        # We only care when the Whisper engine produces a final speech event segment
        if speech_event.type == "transcript" and speech_event.text.strip():
            # Format speaker line
            speaker_tag = speaker_identity.split('@')[0] if '@' in speaker_identity else speaker_identity
            final_text = f"[{speaker_tag}]: {speech_event.text.strip()}\n"
            print(f"💬 [{roomName}] Transcribed segment: {final_text.strip()}")
            
            # Persist and stream line into PostgreSQL
            if db_conn and db_cursor:
                try:
                    db_cursor.execute(
                        """
                        INSERT INTO script_notes (room_name, transcript, updated_at) 
                        VALUES (%s, %s, NOW())
                        ON CONFLICT (room_name) 
                        DO UPDATE SET 
                            transcript = script_notes.transcript || EXCLUDED.transcript, 
                            updated_at = NOW();
                        """,
                        (room_name, final_text)
                    )
                    db_conn.commit()
                except Exception as e:
                    db_conn.rollback()
                    print(f"❌ Database append failed for room {room_name}: {e}")
            else:
                print(f"⚠️ PostgreSQL pool offline. Dropped transcript chunk: {final_text.strip()}")

if __name__ == "__main__":
    # Launch LiveKit Worker Agent daemon
    print("🚀 Starting Sckuppa server-side Whisper AI Transcription Agent Worker...")
    agents.run_app(agents.WorkerOptions(entrypoint_fnc=entrypoint))
