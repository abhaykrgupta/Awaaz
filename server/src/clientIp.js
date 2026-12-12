// Cloud Run terminates TLS at the load balancer and proxies requests, so the real client
// IP arrives via X-Forwarded-For (first entry) rather than the socket's remote address.
export function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length > 0) return xff.split(',')[0].trim();
  return req.socket?.remoteAddress ?? 'unknown';
}
