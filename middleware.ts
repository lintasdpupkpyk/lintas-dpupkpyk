
import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';

const COOKIE = 'lintas_session';

const ALLOWED_USERS = ['dpupkp1', 'dpupkp2'];

async function isValid(token?: string): Promise<boolean> {
  const secret = process.env.SESSION_SECRET;

  if (!token || !secret || secret.length < 32) {
    return false;
  }

  try {
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(secret),
      {
        algorithms: ['HS256'],
      }
    );

    return (
      typeof payload.username === 'string' &&
      ALLOWED_USERS.includes(payload.username)
    );
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // HALAMAN PUBLIK
  if (
    pathname === '/' ||
    pathname === '/login' ||
    pathname === '/api/auth' ||
    pathname.startsWith('/api/auth/')
  ) {
    return NextResponse.next();
  }

  // ASET PUBLIK UNTUK TAMPILAN WEBSITE
  // Endpoint API dan data GeoJSON tetap dilindungi.
  if (
    /\.(?:css|js|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|eot)$/i.test(
      pathname
    )
  ) {
    return NextResponse.next();
  }

  // VALIDASI SESSION
  const token = request.cookies.get(COOKIE)?.value;
  const valid = await isValid(token);

  if (valid) {
    return NextResponse.next();
  }

  // API TANPA SESSION: KIRIM 401
  if (pathname.startsWith('/api/')) {
    return NextResponse.json(
      {
        authenticated: false,
        message: 'Silakan Sign In terlebih dahulu.',
      },
      {
        status: 401,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  }

  // HALAMAN TANPA SESSION: ARAHKAN KE LOGIN
  const login = new URL('/login', request.url);

  login.searchParams.set(
    'redirect',
    pathname + search
  );

  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
