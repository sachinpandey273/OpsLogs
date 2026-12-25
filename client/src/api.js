export async function request(path = '', method = 'GET', data) {
  let response
  try {
    response = await fetch('/api/incidents' + path, {
      method,
      ...(data && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
      signal: AbortSignal.timeout(12000)
    })
  } catch {
    throw new Error('Cannot reach the API. Check your connection and try again.')
  }
  if (response.status === 204) return
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) {
    const message = result?.message || 'The API is unavailable. Please try again.'
    throw Object.assign(new Error(message), { status: response.status, fields: result?.fields })
  }
  return result
}
