export function checkBasicAuth(authHeader: string | null): boolean {
  const appPassword = process.env.APP_PASSWORD;

  if (!appPassword) {
    console.warn('⚠️  APP_PASSWORD not set - allowing access for development');
    return true;
  }

  if (!authHeader || !authHeader.startsWith('Basic ')) {
    return false;
  }

  try {
    const base64Credentials = authHeader.split(' ')[1];
    const credentials = Buffer.from(base64Credentials, 'base64').toString('utf-8');
    const [username, password] = credentials.split(':');

    return username === 'admin' && password === appPassword;
  } catch {
    return false;
  }
}

export function createAuthChallenge(): Response {
  return new Response('Authentication required', {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="SnapSuite", charset="UTF-8"'
    }
  });
}
