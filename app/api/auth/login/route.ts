import { NextRequest, NextResponse } from 'next/server';
import { hashPassword, COOKIE_NAME } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const { password } = await request.json();
    const appPassword = process.env.APP_PASSWORD;

    if (!appPassword) {
      // Dev mode — no password set, just set cookie
      const res = NextResponse.json({ success: true });
      res.cookies.set(COOKIE_NAME, 'dev', { httpOnly: true, sameSite: 'lax', path: '/' });
      return res;
    }

    if (password !== appPassword) {
      return NextResponse.json({ error: 'Incorrect password' }, { status: 401 });
    }

    const token = await hashPassword(appPassword);
    const res = NextResponse.json({ success: true });
    res.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 30, // 30 days
    });
    return res;
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
