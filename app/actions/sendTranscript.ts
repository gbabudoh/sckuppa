'use server';

import nodemailer from 'nodemailer';
import { safeQuery } from '@/lib/db';
import { uploadTranscriptToMinio } from '@/lib/minio';

export async function sendTranscript(roomName: string, recipientEmail: string) {
  try {
    if (!roomName || !recipientEmail) {
      return { success: false, message: 'Invalid roomName or recipientEmail.' };
    }

    console.log(`📨 Fetching transcript for room: ${roomName}`);

    // 1. Fetch transcript from PostgreSQL database
    const noteRes = await safeQuery(
      'SELECT transcript FROM script_notes WHERE room_name = $1',
      [roomName]
    );

    if (noteRes.rows.length === 0 || !noteRes.rows[0].transcript) {
      console.warn(`⚠️ No transcript text exists for room: ${roomName}`);
      return { 
        success: false, 
        message: `No transcription text exists for room ${roomName}. Make sure the voice agent was active.` 
      };
    }

    const rawTranscript = noteRes.rows[0].transcript;

    // 2. Upload transcript to MinIO and get secure download link
    let minioDownloadUrl: string | null = null;
    try {
      minioDownloadUrl = await uploadTranscriptToMinio(roomName, rawTranscript);
    } catch (minioErr) {
      console.error('⚠️ MinIO file storage failed to upload:', minioErr);
    }

    // Format the transcription text neatly for readability
    const formattedTranscript = rawTranscript
      .trim()
      .split('\n')
      .map((line: string) => {
        if (!line.trim()) return '';
        // If it starts with [Speaker], highlight the speaker name
        const match = line.match(/^\[(.*?)\]:\s*(.*)/);
        if (match) {
          const [, speaker, text] = match;
          return `<div style="margin-bottom: 8px;">
            <strong style="color: #3b82f6; font-family: sans-serif; font-size: 13px;">${speaker}</strong>
            <p style="margin: 2px 0 0 0; color: #374151; font-size: 14px; line-height: 1.5; font-family: sans-serif;">${text}</p>
          </div>`;
        }
        return `<p style="margin: 0 0 8px 0; color: #4b5563; font-size: 14px; font-family: sans-serif;">${line}</p>`;
      })
      .join('');

    // 3. Compose premium HTML email template
    const downloadButtonHtml = minioDownloadUrl 
      ? `<div style="text-align: center; margin: 32px 0 24px 0;">
          <a href="${minioDownloadUrl}" target="_blank" style="background: linear-gradient(to right, #2563eb, #4f46e5); color: #ffffff; padding: 14px 28px; border-radius: 12px; font-weight: 700; text-decoration: none; font-size: 13px; letter-spacing: 0.05em; text-transform: uppercase; display: inline-block; font-family: sans-serif; box-shadow: 0 10px 15px -3px rgba(37, 99, 235, 0.25);">
            📥 Download Script-Note File
          </a>
          <p style="margin: 8px 0 0 0; color: #9ca3af; font-size: 10px; font-family: monospace;">Stored in MinIO (Secure download link valid for 7 days)</p>
         </div>`
      : '';

    const emailHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>Your Sckuppa Script-Note is Ready</title>
        </head>
        <body style="margin: 0; padding: 0; background-color: #030712; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
          <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #030712; padding: 40px 20px;">
            <tr>
              <td align="center">
                <table width="100%" max-width="600" style="max-width: 600px; width: 100%; background-color: #0b0f19; border-radius: 24px; overflow: hidden; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.5); border: 1px solid #1f293d;">
                  <!-- Header -->
                  <tr>
                    <td style="background: linear-gradient(to right, #0f172a, #1e293b); padding: 40px 32px; text-align: center; border-bottom: 1px solid #1f293d;">
                      <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 800; letter-spacing: -0.03em;">Sckuppa</h1>
                      <p style="margin: 6px 0 0 0; color: #94a3b8; font-size: 13px; font-family: monospace; text-transform: uppercase; letter-spacing: 0.1em;">AI Script-Note Dispatched</p>
                    </td>
                  </tr>
                  <!-- Content -->
                  <tr>
                    <td style="padding: 40px 32px;">
                      <p style="margin: 0 0 16px 0; font-size: 16px; color: #f3f4f6; line-height: 1.5; font-family: sans-serif;">
                        Hello,
                      </p>
                      <p style="margin: 0 0 24px 0; font-size: 14px; color: #9ca3af; line-height: 1.6; font-family: sans-serif;">
                        Your conversation in call room <strong style="color: #ffffff;">${roomName}</strong> has been successfully transcribed in real time by Sckuppa's server-side Whisper AI engine.
                      </p>
                      
                      <!-- MinIO Download Trigger -->
                      ${downloadButtonHtml}

                      <div style="background-color: #020617; border: 1px solid #1e293b; border-radius: 16px; padding: 24px; margin-bottom: 24px;">
                        <h2 style="margin: 0 0 16px 0; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #4b5563; font-family: monospace;">Live Transcription Logs</h2>
                        <div style="max-height: 400px; overflow-y: auto;">
                          ${formattedTranscript}
                        </div>
                      </div>
                      
                      <hr style="border: 0; border-top: 1px solid #1f293d; margin: 32px 0 24px 0;" />
                      
                      <p style="margin: 0; font-size: 11px; color: #4b5563; line-height: 1.5; text-align: center; font-family: monospace;">
                        Sckuppa Platform • PWA Secured STANDALONE Ecosystem
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
      </html>
    `;

    // 4. Dispatch Email (Branch dynamically between Postal API and SMTP)
    const postalApiKey = process.env.POSTAL_API_KEY;
    const postalApiUrl = process.env.POSTAL_API_URL || 'https://postal.feendesk.com';
    const fromEmail = process.env.POSTAL_FROM_EMAIL || 'noreply@feendesk.com';
    const fromName = process.env.POSTAL_FROM_NAME || 'Sckuppa Calling';

    const usePostalApi = postalApiKey && postalApiKey !== 'your-api-key';

    if (usePostalApi) {
      console.log(`🔌 Connecting to Postal REST API at ${postalApiUrl}...`);
      
      const response = await fetch(`${postalApiUrl}/api/v1/send/message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Postal-API-Key': postalApiKey!,
        },
        body: JSON.stringify({
          to: [recipientEmail],
          from: `${fromName} <${fromEmail}>`,
          sender: fromEmail,
          subject: `Script-Note: ${roomName} conversation summary`,
          html_body: emailHtml,
          text_body: rawTranscript
        })
      });

      const responseData = await response.json();
      if (response.ok && responseData.status === 'success') {
        console.log(`🎉 Transcript successfully dispatched via Postal HTTP API. MessageId: ${responseData.data?.message_id}`);
        return { success: true, message: 'Script-Note emailed successfully via Postal HTTP API!' };
      } else {
        console.warn('⚠️ Postal API dispatch returned error, falling back to SMTP SMTP Relay. Details:', responseData);
      }
    }

    // SMTP Fallback Relay Setup
    const smtpHost = process.env.POSTAL_SMTP_HOST || 'localhost';
    const smtpPort = parseInt(process.env.POSTAL_SMTP_PORT || '25');
    const smtpUser = process.env.POSTAL_SMTP_USER || '';
    const smtpPass = process.env.POSTAL_SMTP_PASS || '';
    const smtpSecure = smtpPort === 465;

    console.log(`🔌 Connecting to SMTP Fallback Relay at ${smtpHost}:${smtpPort} (Secure: ${smtpSecure})...`);

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      tls: {
        rejectUnauthorized: false,
      },
      auth: smtpUser && smtpPass ? {
        user: smtpUser,
        pass: smtpPass,
      } : undefined,
    });

    const info = await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: recipientEmail,
      subject: `Script-Note: ${roomName} conversation summary`,
      html: emailHtml,
    });

    console.log(`🎉 Transcript successfully dispatched via SMTP Relay. MessageId: ${info.messageId}`);
    return { success: true, message: 'Script-Note emailed successfully via SMTP Fallback!' };
  } catch (error: any) {
    console.error('❌ Email dispatch operation failed:', error);
    return { 
      success: false, 
      message: error.message || 'SMTP/Postal delivery client failed. Check host credentials.' 
    };
  }
}
