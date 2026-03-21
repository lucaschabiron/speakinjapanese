import nodemailer from 'nodemailer';

function getAppUrl(): string {
  return process.env.APP_URL ?? process.env.NEXTAUTH_URL ?? 'http://localhost:3000';
}

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_SERVER_HOST,
  port: parseInt(process.env.EMAIL_SERVER_PORT || '587'),
  secure: false,
  auth: {
    user: process.env.EMAIL_SERVER_USER,
    pass: process.env.EMAIL_SERVER_PASSWORD,
  },
});

export async function sendMagicLink(email: string, token: string): Promise<void> {
  const magicLinkUrl = `${getAppUrl()}/auth/verify?token=${token}`;

  const mailOptions = {
    from: process.env.EMAIL_FROM,
    to: email,
    subject: 'Sign in to speakinjapanese.me',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333; text-align: center;">Sign in to speakinjapanese.me</h2>
        
        <p style="color: #666; font-size: 16px;">
          Click the button below to sign in to your account. This link will expire in 15 minutes.
        </p>
        
        <div style="text-align: center; margin: 30px 0;">
          <a href="${magicLinkUrl}" 
             style="background-color: #3B82F6; color: white; padding: 12px 24px; 
                    text-decoration: none; border-radius: 8px; font-weight: 500;
                    display: inline-block;">
            Sign In
          </a>
        </div>
        
        <p style="color: #888; font-size: 14px;">
          If you didn't request this link, you can safely ignore this email.
        </p>
        
        <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
        
        <p style="color: #999; font-size: 12px; text-align: center;">
          speakinjapanese.me - Practice Japanese with AI
        </p>
      </div>
    `,
    text: `
      Sign in to speakinjapanese.me
      
      Click this link to sign in: ${magicLinkUrl}
      
      This link will expire in 15 minutes.
      
      If you didn't request this link, you can safely ignore this email.
    `
  };

  try {
    await transporter.sendMail(mailOptions);
  } catch (error) {
    console.error('Error sending magic link email:', error);
    throw new Error('Failed to send magic link email');
  }
}
